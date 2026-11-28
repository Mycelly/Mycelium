package app.mycelium.clean

import android.content.Context
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.core.graphics.drawable.toBitmap
import app.mycelium.engine.MyceliumEngine
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.mapNotNull
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap

/** One app on the map. key = package, "" = lookups Android could not tie to an app. */
data class MapApp(val key: String, val label: String, val lookups: Long, val trackers: Long, val guessed: Long, val uid: Long) {
    val unknown get() = key.isEmpty()
    /** Most of its lookups were guessed from the app on screen. */
    val mostlyGuessed get() = !unknown && guessed * 2 > lookups
    /** Per-app rules only apply to uid-attributed lookups, so offer them only when nearly all are. */
    val reliable get() = !unknown && lookups > 0 && uid * 10 >= lookups * 9
}

data class MapCompany(val name: String, val category: String, val hits: Long, val blockedHits: Long, val apps: Int, val blockedEverywhere: Boolean)
data class Strand(val app: String, val company: String, val category: String, val hits: Long, val blockedHits: Long, val cut: Boolean)
data class Rule(val scope: String, val value: String, val pkg: String)

data class Network(
    val lookups: Long = 0, val trackerLookups: Long = 0, val blockedLookups: Long = 0, val companyCount: Int = 0,
    val apps: List<MapApp> = emptyList(), val companies: List<MapCompany> = emptyList(),
    val strands: List<Strand> = emptyList(), val allStrands: List<Strand> = emptyList(), val allCompanies: List<MapCompany> = emptyList(),
    val allApps: List<MapApp> = emptyList(), val hourly: List<Long> = emptyList(),
    val rules: List<Rule> = emptyList(), val usageAccess: Boolean = true, val watched: Int = 0, val loaded: Boolean = false,
)

/** A live DNS or tripwire row from the engine's event stream. */
data class LiveHit(val app: String, val company: String?, val blocked: Boolean)

/** Thin wrapper over MyceliumEngine.call (docs/api.md). Every function blocks: call off the main thread. */
object Engine {
    const val DAY_MS = 24 * 3600_000L
    const val MAP_APPS = 8
    const val MAP_COMPANIES = 10

    fun call(ctx: Context, method: String, args: JSONObject = JSONObject()): JSONObject {
        MyceliumEngine.init(ctx)
        return JSONObject(MyceliumEngine.call(method, args.toString()))
    }

    fun sql(ctx: Context, query: String): List<JSONObject> {
        val r = call(ctx, "sql", JSONObject().put("query", query))
        return r.optJSONArray("rows").objects()
    }

    fun vpnRunning(): Boolean = JSONObject(MyceliumEngine.state.value).optString("vpn") == "running"

    /** Watches every launchable app (system apps included). Returns how many are watched. */
    fun watchAll(ctx: Context): Int {
        call(ctx, "seed_apps")
        val apps = call(ctx, "apps", JSONObject().put("include_system", true)).optJSONArray("apps") ?: JSONArray()
        val pkgs = JSONArray()
        for (i in 0 until apps.length()) pkgs.put(apps.getJSONObject(i).getString("package"))
        val r = call(ctx, "watch", JSONObject().put("packages", pkgs))
        return r.optJSONArray("watching")?.length() ?: 0
    }

    fun watch(ctx: Context, pkg: String) {
        call(ctx, "watch", JSONObject().put("packages", JSONArray().put(pkg)))
    }

    /** {"ok":true} | {"needs_consent":true} | {"error":...} */
    fun start(ctx: Context): JSONObject = call(ctx, "vpn", JSONObject().put("action", "start"))

    fun stop(ctx: Context) { call(ctx, "vpn", JSONObject().put("action", "stop")) }

    fun usageAccess(ctx: Context) = call(ctx, "usage_access").optBoolean("granted")

    fun openUsageAccess(ctx: Context) { call(ctx, "usage_access_settings") }

    fun rules(ctx: Context): List<Rule> = call(ctx, "rules").optJSONArray("rules").objects()
        .map { Rule(it.optString("scope"), it.optString("value"), it.optString("package", "*")) }

    private fun companyRule(name: String, pkg: String) = JSONObject().put("scope", "company").put("value", name).put("package", pkg)

    /** pkg "*" = every app. */
    fun block(ctx: Context, company: String, pkg: String = "*") { call(ctx, "block", companyRule(company, pkg)) }

    fun unblock(ctx: Context, company: String, pkg: String = "*") { call(ctx, "unblock", companyRule(company, pkg)) }

    /** One company rule per tracker company in the engine's trackers.json. */
    fun blockAll(ctx: Context) {
        val have = rules(ctx).filter { it.scope == "company" && it.pkg == "*" }.map { it.value }.toSet()
        for (c in trackerCompanies(ctx) - have) block(ctx, c)
    }

    fun unblockAll(ctx: Context) {
        for (r in rules(ctx)) call(ctx, "unblock", JSONObject().put("scope", r.scope).put("value", r.value).put("package", r.pkg))
    }

    private fun trackerCompanies(ctx: Context): Set<String> {
        val json = JSONObject(ctx.assets.open("trackers.json").bufferedReader().use { it.readText() })
        return json.keys().asSequence().map { json.getJSONObject(it).getString("company") }.toSortedSet()
    }

    /** Last 24 hours of live (non-simulated) DNS lookups, shaped for the map. */
    fun network(ctx: Context): Network {
        val since = System.currentTimeMillis() - DAY_MS
        val live = "e.kind='dns' AND e.sim=0 AND e.ts>=$since"
        val t = sql(ctx, "SELECT COUNT(*) lookups, COALESCE(SUM(e.company IS NOT NULL),0) trackers, " +
            "COALESCE(SUM(e.verdict='blocked'),0) blocked, COUNT(DISTINCT e.company) companies FROM event e WHERE $live").firstOrNull()
        val apps = sql(ctx, "SELECT e.package package, a.label label, COUNT(*) n, COALESCE(SUM(e.company IS NOT NULL),0) t, " +
            "COALESCE(SUM(e.how='guess_fg'),0) g, COALESCE(SUM(e.how IN ('uid_dns','uid_tcp')),0) u " +
            "FROM event e LEFT JOIN app a ON a.package=e.package WHERE $live GROUP BY e.package ORDER BY t DESC, n DESC LIMIT 60")
            .map {
                val pkg = it.str("package") ?: ""
                MapApp(pkg, if (pkg.isEmpty()) "Unknown app" else it.str("label") ?: pkg.substringAfterLast('.'),
                    it.optLong("n"), it.optLong("t"), it.optLong("g"), it.optLong("u"))
            }
        val rules = rules(ctx)
        val everywhere = rules.filter { it.scope == "company" && it.pkg == "*" }.map { it.value }.toSet()
        val perApp = rules.filter { it.scope == "company" && it.pkg != "*" }.map { it.pkg to it.value }.toSet()
        val all = sql(ctx, "SELECT e.package package, e.company company, MAX(e.category) category, COUNT(*) n, " +
            "COALESCE(SUM(e.verdict='blocked'),0) b FROM event e WHERE $live AND e.company IS NOT NULL " +
            "GROUP BY e.package, e.company ORDER BY n DESC LIMIT 500")
            .map {
                val pkg = it.str("package") ?: ""
                val c = it.getString("company")
                Strand(pkg, c, it.optString("category"), it.optLong("n"), it.optLong("b"), c in everywhere || (pkg to c) in perApp)
            }
        val allCompanies = all.groupBy { it.company }.map { (name, list) ->
            MapCompany(name, list.maxBy { it.hits }.category, list.sumOf { it.hits }, list.sumOf { it.blockedHits },
                list.size, name in everywhere)
        }.sortedByDescending { it.hits }
        val top = apps.take(MAP_APPS)
        val topKeys = top.map { it.key }.toSet()
        val onMap = all.filter { it.app in topKeys }
        val companies = allCompanies.filter { c -> onMap.any { it.company == c.name } }.take(MAP_COMPANIES)
        val names = companies.map { it.name }.toSet()
        return Network(
            lookups = t?.optLong("lookups") ?: 0, trackerLookups = t?.optLong("trackers") ?: 0,
            blockedLookups = t?.optLong("blocked") ?: 0, companyCount = t?.optInt("companies") ?: 0,
            apps = top, companies = companies, strands = onMap.filter { it.company in names },
            allStrands = all, allCompanies = allCompanies, allApps = apps, rules = rules,
            hourly = call(ctx, "timeline", JSONObject().put("bucket_ms", 3600_000L)).optJSONArray("buckets").objects().map { it.optLong("tracker_hits") },
            usageAccess = usageAccess(ctx), watched = call(ctx, "watched").optJSONArray("apps")?.length() ?: 0, loaded = true,
        )
    }

    /** Engine signal colors (packet_types.json signal_kinds), so the UI hardcodes no category colors. */
    @Volatile private var kinds: Map<String, Color>? = null

    fun signalColors(ctx: Context): Map<String, Color> = kinds ?: call(ctx, "packet_types").optJSONArray("signal_kinds").objects()
        .mapNotNull { k -> runCatching { k.getString("id") to Color(android.graphics.Color.parseColor(k.getString("color"))) }.getOrNull() }
        .toMap().also { kinds = it }

    private val icons = ConcurrentHashMap<String, ImageBitmap>()

    fun icon(ctx: Context, pkg: String): ImageBitmap? {
        if (pkg.isEmpty()) return null
        icons[pkg]?.let { return it }
        return runCatching { ctx.packageManager.getApplicationIcon(pkg).toBitmap(96, 96).asImageBitmap() }.getOrNull()
            ?.also { icons[pkg] = it }
    }

    /** Live dns/tripwire rows; simulated rows are skipped (the map shows live data only). */
    val hits: Flow<LiveHit> = MyceliumEngine.events.mapNotNull { raw ->
        val o = runCatching { JSONObject(raw) }.getOrNull() ?: return@mapNotNull null
        if (o.optString("type") != "event") return@mapNotNull null
        val row = o.optJSONObject("row") ?: return@mapNotNull null
        val kind = row.optString("kind")
        if ((kind != "dns" && kind != "tripwire") || row.optInt("sim") == 1) return@mapNotNull null
        LiveHit(row.str("package") ?: "", row.str("company"), kind == "tripwire" || row.optString("verdict") == "blocked")
    }.flowOn(Dispatchers.Default)

    fun JSONArray?.objects(): List<JSONObject> = if (this == null) emptyList() else List(length()) { getJSONObject(it) }

    fun JSONObject.str(k: String): String? = if (!has(k) || isNull(k)) null else optString(k).ifEmpty { null }
}
