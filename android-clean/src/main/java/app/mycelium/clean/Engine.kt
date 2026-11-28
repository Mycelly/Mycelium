package app.mycelium.clean

import android.content.Context
import app.mycelium.engine.MyceliumEngine
import org.json.JSONArray
import org.json.JSONObject

data class AppHit(val label: String, val guessed: Boolean, val unknown: Boolean, val hits: Long)
data class Company(val name: String, val category: String, val hits: Long, val blockedHits: Long, val blocked: Boolean, val apps: List<AppHit>)
data class Snapshot(
    val lookups: Long = 0, val trackerLookups: Long = 0, val blockedLookups: Long = 0,
    val companies: List<Company> = emptyList(), val ruleCount: Int = 0, val usageAccess: Boolean = false, val watched: Int = 0,
)

/** Thin wrapper over MyceliumEngine.call (docs/api.md). Every function blocks: call off the main thread. */
object Engine {
    private const val DAY_MS = 24 * 3600_000L

    fun call(ctx: Context, method: String, args: JSONObject = JSONObject()): JSONObject {
        MyceliumEngine.init(ctx)
        return JSONObject(MyceliumEngine.call(method, args.toString()))
    }

    private fun sql(ctx: Context, query: String): List<JSONObject> {
        val r = call(ctx, "sql", JSONObject().put("query", query))
        val rows = r.optJSONArray("rows") ?: return emptyList()
        return List(rows.length()) { rows.getJSONObject(it) }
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

    private fun rules(ctx: Context): List<JSONObject> {
        val a = call(ctx, "rules").optJSONArray("rules") ?: return emptyList()
        return List(a.length()) { a.getJSONObject(it) }
    }

    private fun companyRule(name: String) = JSONObject().put("scope", "company").put("value", name)

    fun block(ctx: Context, company: String) { call(ctx, "block", companyRule(company)) }

    fun unblock(ctx: Context, company: String) { call(ctx, "unblock", companyRule(company)) }

    /** One company rule per tracker company in the engine's trackers.json. */
    fun blockAll(ctx: Context) {
        val have = rules(ctx).filter { it.optString("scope") == "company" && it.optString("package") == "*" }
            .map { it.optString("value") }.toSet()
        for (c in trackerCompanies(ctx) - have) block(ctx, c)
    }

    fun unblockAll(ctx: Context) {
        for (r in rules(ctx)) call(ctx, "unblock", JSONObject()
            .put("scope", r.optString("scope")).put("value", r.optString("value")).put("package", r.optString("package", "*")))
    }

    private fun trackerCompanies(ctx: Context): Set<String> {
        val json = JSONObject(ctx.assets.open("trackers.json").bufferedReader().use { it.readText() })
        return json.keys().asSequence().map { json.getJSONObject(it).getString("company") }.toSortedSet()
    }

    /** Last 24 hours of live (non-simulated) DNS lookups. */
    fun snapshot(ctx: Context): Snapshot {
        val since = System.currentTimeMillis() - DAY_MS
        val live = "e.kind='dns' AND e.sim=0 AND e.ts>=$since"
        val t = sql(ctx, "SELECT COUNT(*) lookups, COALESCE(SUM(e.company IS NOT NULL),0) trackers, " +
            "COALESCE(SUM(e.verdict='blocked'),0) blocked FROM event e WHERE $live").firstOrNull()
        val rows = sql(ctx, "SELECT e.company company, MAX(e.category) category, e.package package, a.label label, " +
            "CASE WHEN e.how='guess_fg' THEN 1 ELSE 0 END guessed, COUNT(*) n, COALESCE(SUM(e.verdict='blocked'),0) b " +
            "FROM event e LEFT JOIN app a ON a.package=e.package WHERE $live AND e.company IS NOT NULL " +
            "GROUP BY e.company, e.package, guessed ORDER BY n DESC LIMIT 500")
        val rules = rules(ctx)
        val blocked = rules.filter { it.optString("scope") == "company" && it.optString("package") == "*" }
            .map { it.optString("value") }.toSet()
        val companies = rows.groupBy { it.getString("company") }.map { (name, list) ->
            Company(
                name = name,
                category = list.first().optString("category"),
                hits = list.sumOf { it.optLong("n") },
                blockedHits = list.sumOf { it.optLong("b") },
                blocked = name in blocked,
                apps = list.map {
                    val pkg = it.str("package")
                    AppHit(label = it.str("label") ?: pkg ?: "Unknown app", guessed = it.optInt("guessed") == 1,
                        unknown = pkg == null, hits = it.optLong("n"))
                }.sortedByDescending { it.hits },
            )
        }.sortedByDescending { it.hits }
        return Snapshot(
            lookups = t?.optLong("lookups") ?: 0, trackerLookups = t?.optLong("trackers") ?: 0,
            blockedLookups = t?.optLong("blocked") ?: 0, companies = companies, ruleCount = rules.size,
            usageAccess = usageAccess(ctx), watched = call(ctx, "watched").optJSONArray("apps")?.length() ?: 0,
        )
    }

    private fun JSONObject.str(k: String): String? = if (isNull(k)) null else optString(k).ifEmpty { null }
}
