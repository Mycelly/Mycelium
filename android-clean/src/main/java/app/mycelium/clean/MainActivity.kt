package app.mycelium.clean

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import android.net.VpnService
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import app.mycelium.engine.MyceliumEngine
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { SoftTheme { MainScreen() } }
    }
}

private sealed interface StartResult {
    data object Started : StartResult
    data object NeedsConsent : StartResult
    data class Failed(val message: String) : StartResult
}

/** Watches every launchable app, then asks the engine to start the VPN. */
private suspend fun tryStart(ctx: Context): StartResult = withContext(Dispatchers.IO) {
    if (Engine.watchAll(ctx) == 0) return@withContext StartResult.Failed("No apps found to protect.")
    val r = Engine.start(ctx)
    when {
        r.optBoolean("ok") -> StartResult.Started
        r.optBoolean("needs_consent") -> StartResult.NeedsConsent
        else -> StartResult.Failed("Could not start protection (${r.optString("error", "unknown error")}).")
    }
}

@Composable
private fun MainScreen() {
    val ctx = LocalContext.current
    val s = LocalSoft.current
    val scope = rememberCoroutineScope()
    val state by MyceliumEngine.state.collectAsStateWithLifecycle()
    val vpn = remember(state) { JSONObject(state).optString("vpn") }
    var snap by remember { mutableStateOf(Snapshot()) }
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }
    var confirmBlockAll by remember { mutableStateOf(false) }
    var tick by remember { mutableIntStateOf(0) }

    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(lifecycle, tick, vpn) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                snap = withContext(Dispatchers.IO) { Engine.snapshot(ctx) }
                delay(3000)
            }
        }
    }

    fun act(work: (Context) -> Unit) {
        scope.launch {
            busy = true
            withContext(Dispatchers.IO) { work(ctx) }
            busy = false
            tick++
        }
    }

    val consent = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        if (r.resultCode != Activity.RESULT_OK) {
            busy = false
            message = "Android needs your OK to start protection."
            return@rememberLauncherForActivityResult
        }
        scope.launch {
            val again = tryStart(ctx)
            message = (again as? StartResult.Failed)?.message
            busy = false
        }
    }

    fun begin() {
        scope.launch {
            busy = true
            message = null
            when (val r = tryStart(ctx)) {
                StartResult.Started -> busy = false
                StartResult.NeedsConsent -> {
                    val intent = VpnService.prepare(ctx)
                    if (intent != null) consent.launch(intent) else { message = (tryStart(ctx) as? StartResult.Failed)?.message; busy = false }
                }
                is StartResult.Failed -> { message = r.message; busy = false }
            }
            tick++
        }
    }

    val notifications = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { begin() }

    fun onToggle() {
        if (vpn == "running") { act { Engine.stop(it) }; return }
        val needAsk = Build.VERSION.SDK_INT >= 33 &&
            ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        if (needAsk) notifications.launch(Manifest.permission.POST_NOTIFICATIONS) else begin()
    }

    val insets = WindowInsets.safeDrawing.asPaddingValues()
    LazyColumn(
        modifier = Modifier.fillMaxSize().background(s.bg),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = insets.calculateTopPadding() + 16.dp,
            bottom = insets.calculateBottomPadding() + 24.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        item {
            Column {
                Text("Mycelium", fontSize = 34.sp, fontWeight = FontWeight.Bold, color = s.text,
                    modifier = Modifier.semantics { heading() })
                Spacer(Modifier.height(4.dp))
                Text("See which domains your apps look up, when, and which app asked.", color = s.muted, fontSize = 15.sp)
            }
        }
        item { ProtectionCard(vpn, busy, snap.watched, message, ::onToggle) }
        item { StatsCard(snap) }
        if (!snap.usageAccess) item { AppNamesCard { scope.launch(Dispatchers.IO) { Engine.openUsageAccess(ctx) } } }
        item {
            TrackerHeader(
                hasRules = snap.ruleCount > 0, busy = busy,
                onBlockAll = { confirmBlockAll = true }, onUnblockAll = { act { Engine.unblockAll(it) } },
            )
        }
        if (snap.companies.isEmpty()) {
            item { CardBox { Text(if (vpn == "running") "No tracker lookups yet. Use your apps and check back." else
                "Start protection to see which tracker companies your apps contact.", color = s.muted) } }
        }
        items(snap.companies, key = { it.name }) { c ->
            CompanyCard(c, busy) { act { ctx -> if (c.blocked) Engine.unblock(ctx, c.name) else Engine.block(ctx, c.name) } }
        }
        item { HelpCard() }
        item {
            Text(
                "Mycelium sees DNS lookups only: the domain, the time and the app that asked. It does not see what apps " +
                    "send. The log stays on this phone. Allowed lookups are still answered by your network's DNS server.",
                color = s.muted, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 4.dp),
            )
        }
    }

    if (confirmBlockAll) {
        AlertDialog(
            onDismissRequest = { confirmBlockAll = false },
            title = { Text("Block all trackers?") },
            text = {
                Text("Mycelium will block lookups to every tracker company it knows, in all apps.\n\n" +
                    "Some apps or sites may break: sign-in, payments, maps, videos or ads can stop working. " +
                    "You can unblock any company, or tap Unblock all, at any time.\n\nBlocking applies to new connections.")
            },
            confirmButton = {
                TextButton(onClick = { confirmBlockAll = false; act { Engine.blockAll(it) } }) { Text("Block all", color = s.danger) }
            },
            dismissButton = { TextButton(onClick = { confirmBlockAll = false }) { Text("Cancel") } },
            containerColor = s.surface, titleContentColor = s.text, textContentColor = s.muted,
        )
    }
}

@Composable
private fun CardBox(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    val s = LocalSoft.current
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(24.dp),
        color = s.surface,
        shadowElevation = if (s.dark) 0.dp else 2.dp,
        border = if (s.dark) BorderStroke(1.dp, s.separator) else null,
    ) { Box(Modifier.padding(20.dp)) { content() } }
}

@Composable
private fun ProtectionCard(vpn: String, busy: Boolean, watched: Int, message: String?, onToggle: () -> Unit) {
    val s = LocalSoft.current
    val on = vpn == "running"
    val dot by animateColorAsState(if (on) s.good else s.faint, label = "dot")
    CardBox {
        Column {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(10.dp).clip(CircleShape).background(dot))
                Spacer(Modifier.width(8.dp))
                Text(if (on) "Protection is on" else "Protection is off", color = s.text, fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
            }
            Spacer(Modifier.height(6.dp))
            Text(
                when {
                    on -> "Monitoring $watched apps. New apps are added when you install them."
                    vpn == "dead" -> "Protection stopped unexpectedly. Tap Start to turn it back on."
                    else -> "Starting watches every app on this phone through a local VPN. Nothing is sent to us."
                },
                color = s.muted, fontSize = 15.sp,
            )
            Spacer(Modifier.height(20.dp))
            Button(
                onClick = onToggle, enabled = !busy,
                modifier = Modifier.fillMaxWidth().height(64.dp),
                shape = RoundedCornerShape(32.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (on) s.neutralBg else s.accent, contentColor = if (on) s.text else s.onAccent,
                ),
            ) {
                if (busy) CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp, color = if (on) s.text else s.onAccent)
                else Text(if (on) "Stop protection" else "Start protection", fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
            }
            if (message != null) {
                Spacer(Modifier.height(10.dp))
                Text(message, color = s.danger, fontSize = 14.sp)
            }
        }
    }
}

@Composable
private fun StatsCard(snap: Snapshot) {
    val s = LocalSoft.current
    CardBox {
        Column {
            Text("Last 24 hours", color = s.muted, fontSize = 13.sp)
            Spacer(Modifier.height(12.dp))
            Row(Modifier.fillMaxWidth()) {
                Stat("Lookups", snap.lookups, s.text, Modifier.weight(1f))
                Stat("Tracker lookups", snap.trackerLookups, s.danger, Modifier.weight(1f))
                Stat("Blocked", snap.blockedLookups, s.good, Modifier.weight(1f))
            }
            Spacer(Modifier.height(8.dp))
            Text("${snap.companies.size} tracker companies contacted", color = s.muted, fontSize = 13.sp)
        }
    }
}

@Composable
private fun Stat(label: String, value: Long, color: Color, modifier: Modifier) {
    val s = LocalSoft.current
    Column(modifier) {
        Text("%,d".format(value), color = color, fontSize = 28.sp, fontWeight = FontWeight.Bold)
        Text(label, color = s.muted, fontSize = 13.sp)
    }
}

@Composable
private fun AppNamesCard(onOpen: () -> Unit) {
    val s = LocalSoft.current
    CardBox {
        Column {
            Text("Show app names", color = s.text, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
            Spacer(Modifier.height(6.dp))
            Text(
                "Android usually tells Mycelium which app made a lookup. When it can't, Mycelium can guess from the app " +
                    "on screen. That needs Usage access. Guesses are marked \"guessed\"; the rest stay \"Unknown app\".",
                color = s.muted, fontSize = 14.sp,
            )
            Spacer(Modifier.height(12.dp))
            TextButton(onClick = onOpen, contentPadding = PaddingValues(0.dp)) { Text("Open Usage access", color = s.accent) }
        }
    }
}

@Composable
private fun TrackerHeader(hasRules: Boolean, busy: Boolean, onBlockAll: () -> Unit, onUnblockAll: () -> Unit) {
    val s = LocalSoft.current
    Column(Modifier.padding(top = 8.dp)) {
        Text("Tracker companies", color = s.text, fontSize = 22.sp, fontWeight = FontWeight.Bold,
            modifier = Modifier.semantics { heading() })
        Spacer(Modifier.height(10.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Pill("Block all trackers", s.danger, s.dangerBg, enabled = !busy, onClick = onBlockAll)
            Pill("Unblock all", s.text, s.neutralBg, enabled = !busy && hasRules, onClick = onUnblockAll)
        }
        Spacer(Modifier.height(10.dp))
        Text("Blocking applies to new connections. An app that is already connected may keep working until it reconnects.",
            color = s.muted, fontSize = 13.sp)
    }
}

@Composable
private fun Pill(text: String, fg: Color, bg: Color, enabled: Boolean = true, onClick: (() -> Unit)? = null) {
    val m = Modifier.clip(RoundedCornerShape(50)).background(bg)
        .let { if (onClick != null && enabled) it.clickable(onClick = onClick) else it }
        .padding(horizontal = 14.dp, vertical = 8.dp)
    Text(text, color = if (enabled) fg else fg.copy(alpha = 0.4f), fontSize = 14.sp, fontWeight = FontWeight.Medium, modifier = m)
}

@Composable
private fun CompanyCard(c: Company, busy: Boolean, onToggle: () -> Unit) {
    val s = LocalSoft.current
    CardBox {
        Column {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(c.name, color = s.text, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                    Text(
                        "${c.category.replaceFirstChar { it.uppercase() }} · ${"%,d".format(c.hits)} lookups" +
                            if (c.blockedHits > 0) " · ${"%,d".format(c.blockedHits)} blocked" else "",
                        color = s.muted, fontSize = 13.sp,
                    )
                }
                if (c.blocked) Pill("Blocked · Unblock", s.good, s.goodBg, enabled = !busy, onClick = onToggle)
                else Pill("Block", s.danger, s.dangerBg, enabled = !busy, onClick = onToggle)
            }
            Spacer(Modifier.height(10.dp))
            val shown = c.apps.take(4)
            for (a in shown) {
                val name = when {
                    a.unknown -> "Unknown app"
                    a.guessed -> "${a.label} (guessed)"
                    else -> a.label
                }
                Row(Modifier.fillMaxWidth().padding(vertical = 2.dp)) {
                    Text(name, color = if (a.unknown || a.guessed) s.muted else s.text, fontSize = 14.sp, modifier = Modifier.weight(1f))
                    Text("%,d".format(a.hits), color = s.muted, fontSize = 14.sp)
                }
            }
            if (c.apps.size > shown.size) Text("+${c.apps.size - shown.size} more", color = s.muted, fontSize = 13.sp)
        }
    }
}

@Composable
private fun HelpCard() {
    val s = LocalSoft.current
    var open by remember { mutableStateOf(false) }
    Surface(
        modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(24.dp), color = s.surface,
        shadowElevation = if (s.dark) 0.dp else 2.dp, border = if (s.dark) BorderStroke(1.dp, s.separator) else null,
    ) {
        Column {
            Row(
                Modifier.fillMaxWidth().clickable { open = !open }.padding(20.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Not seeing lookups?", color = s.text, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                Text(if (open) "Hide" else "Show", color = s.accent, fontSize = 14.sp)
            }
            AnimatedVisibility(open) {
                Column(Modifier.padding(start = 20.dp, end = 20.dp, bottom = 20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    HelpItem("Turn off Private DNS", "Settings → search \"Private DNS\" → Off (or Automatic). With a Private DNS server set, apps skip Mycelium.")
                    HelpItem("Turn off Chrome's secure DNS", "Chrome → Settings → Privacy and security → Use secure DNS → Off.")
                    HelpItem("Xiaomi: allow autostart", "Settings → Apps → Manage apps → Mycelium → Autostart on.")
                    HelpItem("No battery limits", "Settings → Apps → Manage apps → Mycelium → Battery saver → No restrictions. Otherwise Android may stop protection in the background.")
                    HelpItem("One VPN at a time", "Another VPN app turns Mycelium off. Apps with their own secure DNS or fixed server addresses are not seen.")
                }
            }
        }
    }
}

@Composable
private fun HelpItem(title: String, body: String) {
    val s = LocalSoft.current
    Column {
        Text(title, color = s.text, fontSize = 15.sp, fontWeight = FontWeight.Medium)
        Text(body, color = s.muted, fontSize = 14.sp)
    }
}
