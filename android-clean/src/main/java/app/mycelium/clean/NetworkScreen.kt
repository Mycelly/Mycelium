package app.mycelium.clean

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.BottomSheetDefaults
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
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
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun NetworkScreen(vpn: String, protection: Protection) {
    val ctx = LocalContext.current
    val s = LocalSoft.current
    val scope = rememberCoroutineScope()
    var net by remember { mutableStateOf(Network()) }
    var tick by remember { mutableIntStateOf(0) }
    var busy by remember { mutableStateOf(false) }
    var selected by remember { mutableStateOf<Target?>(null) }
    val running = vpn == "running"

    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(lifecycle, tick, vpn) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                runCatching { withContext(Dispatchers.IO) { Engine.network(ctx) } }.onSuccess { net = it }
                delay(4000)
            }
        }
    }

    fun act(work: (android.content.Context) -> Unit) {
        scope.launch {
            busy = true
            withContext(Dispatchers.IO) { work(ctx) }
            busy = false
            tick++
        }
    }

    val insets = WindowInsets.safeDrawing.asPaddingValues()
    LazyColumn(
        modifier = Modifier.fillMaxSize().background(s.bg),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = insets.calculateTopPadding() + 12.dp,
            bottom = insets.calculateBottomPadding() + 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            Column(Modifier.padding(horizontal = 4.dp)) {
                Eyebrow("Mycelium", s.accent)
                Text("Network", color = s.text, fontSize = 34.sp, fontWeight = FontWeight.Bold, modifier = Modifier.semantics { heading() })
            }
        }
        item { HeroCard(vpn, net, protection) }
        item {
            MapCard(net, running, selected) { t -> selected = if (selected == t) null else t }
        }
        if (!net.usageAccess) item { UsageAccessCard { scope.launch(Dispatchers.IO) { Engine.openUsageAccess(ctx) } } }
        val open = net.allCompanies.filter { !it.blockedEverywhere }
        if (open.isNotEmpty()) {
            item { NeedsHeader(open.size) }
            items(open.take(6), key = { it.name }) { c ->
                CompanyRow(c, busy, onOpen = { selected = Target.Company(c.name) }) { act { Engine.block(it, c.name) } }
            }
        }
        item {
            Text(
                "Mycelium sees DNS lookups only: the domain, the time and the app that asked. It does not see what apps send. " +
                    "The log stays on this phone. Allowed lookups are answered by your network's DNS server, which receives them.",
                color = s.muted, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 4.dp, vertical = 4.dp),
            )
        }
    }

    val t = selected
    if (t != null) {
        DetailSheet(t, net, running, busy, onDismiss = { selected = null }, act = ::act)
    }
}

@Composable
private fun HeroCard(vpn: String, net: Network, p: Protection) {
    val s = LocalSoft.current
    val on = vpn == "running"
    val dot by animateColorAsState(if (on) s.good else s.faint, label = "dot")
    CardBox {
        Column {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(8.dp).clip(CircleShape).background(dot))
                Spacer(Modifier.width(8.dp))
                Text(if (on) "Monitoring" else if (vpn == "dead") "Stopped unexpectedly" else "Not monitoring",
                    color = s.text, fontSize = 15.sp, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
                Text("Last 24 hours", color = s.muted, fontSize = 13.sp)
            }
            Spacer(Modifier.height(14.dp))
            Text(fmt(net.trackerLookups), color = s.text, fontSize = 44.sp, fontWeight = FontWeight.Bold, lineHeight = 46.sp)
            Text("tracker lookups", color = s.muted, fontSize = 14.sp)
            if (net.hourly.any { it > 0 }) {
                Spacer(Modifier.height(10.dp))
                Sparkline(net.hourly, s.accent)
            }
            Spacer(Modifier.height(14.dp))
            Row(Modifier.fillMaxWidth()) {
                Stat("Lookups", fmt(net.lookups), s.text, Modifier.weight(1f))
                Stat("Companies", fmt(net.companyCount), s.accent, Modifier.weight(1f))
                Stat("Blocked", fmt(net.blockedLookups), s.good, Modifier.weight(1f))
            }
            Spacer(Modifier.height(18.dp))
            Button(
                onClick = p.toggle, enabled = !p.busy, modifier = Modifier.fillMaxWidth().height(56.dp),
                shape = RoundedCornerShape(28.dp),
                colors = ButtonDefaults.buttonColors(containerColor = if (on) s.neutralBg else s.accent, contentColor = if (on) s.text else s.onAccent,
                    disabledContainerColor = s.neutralBg, disabledContentColor = s.muted),
            ) {
                if (p.busy) CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp, color = s.muted)
                else Text(if (on) "Stop monitoring" else "Start monitoring", fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
            }
            Spacer(Modifier.height(8.dp))
            Text(
                when {
                    on -> "Watching ${fmt(net.watched)} apps through a local VPN on this phone. New apps are added when installed."
                    vpn == "dead" -> "Android stopped monitoring. Tap Start to turn it back on."
                    else -> "Starts a local VPN that sees each app's DNS lookups. Nothing is sent to us."
                },
                color = s.muted, fontSize = 13.sp,
            )
            p.message?.let { Spacer(Modifier.height(6.dp)); Text(it, color = s.danger, fontSize = 13.sp) }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MapCard(net: Network, running: Boolean, selected: Target?, onTap: (Target) -> Unit) {
    val s = LocalSoft.current
    CardBox(padding = 12.dp) {
        Column {
            Row(Modifier.padding(start = 8.dp, end = 8.dp, top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Title("Live map", Modifier.weight(1f))
                if (running) LiveBadge()
            }
            Text("Top ${Engine.MAP_APPS} apps and the tracker companies they contacted. Tap to see more.",
                color = s.muted, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp))
            Box(contentAlignment = Alignment.Center) {
                NetworkMap(net, running, selected, onTap)
                val empty = when {
                    !net.loaded -> null
                    net.apps.isEmpty() && running -> "Listening. Use an app and its threads appear here."
                    net.apps.isEmpty() -> "Start monitoring to draw this phone's network."
                    net.companies.isEmpty() -> "No tracker lookups in the last 24 hours."
                    else -> null
                }
                if (empty != null) {
                    Text(empty, color = s.muted, fontSize = 14.sp, textAlign = TextAlign.Center,
                        modifier = Modifier.align(Alignment.BottomCenter).padding(horizontal = 24.dp, vertical = 20.dp))
                }
            }
            FlowRow(Modifier.padding(horizontal = 8.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(14.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Legend(s.thread, "Thread = tracker lookups")
                Legend(s.danger, "Cut = blocked")
                Legend(s.faint, "Dashed = guessed app")
            }
        }
    }
}

@Composable
private fun LiveBadge() {
    val s = LocalSoft.current
    Row(Modifier.clip(RoundedCornerShape(50)).background(s.goodBg).padding(horizontal = 10.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(6.dp).clip(CircleShape).background(s.good))
        Spacer(Modifier.width(6.dp))
        Text("Live", color = s.good, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun Legend(color: Color, text: String) {
    val s = LocalSoft.current
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.width(14.dp).height(2.dp).background(color))
        Spacer(Modifier.width(6.dp))
        Text(text, color = s.muted, fontSize = 12.sp)
    }
}

@Composable
private fun NeedsHeader(count: Int) {
    val s = LocalSoft.current
    Column(Modifier.padding(start = 4.dp, end = 4.dp, top = 8.dp)) {
        Title("Needs blocking")
        Text("$count tracker ${if (count == 1) "company" else "companies"} reached this phone and are not blocked.",
            color = s.muted, fontSize = 13.sp)
    }
}

@Composable
fun CompanyRow(c: MapCompany, busy: Boolean, onOpen: () -> Unit, onBlock: () -> Unit) {
    val s = LocalSoft.current
    CardBox(Modifier.clip(RoundedCornerShape(28.dp)).clickable(onClick = onOpen), padding = 16.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(c.name, color = s.text, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                Text("${categoryName(c.category)} · ${fmt(c.hits)} lookups · ${c.apps} ${if (c.apps == 1) "app" else "apps"}",
                    color = s.muted, fontSize = 13.sp)
            }
            Pill("Block", s.danger, s.dangerBg, enabled = !busy, onClick = onBlock)
        }
    }
}

@Composable
private fun UsageAccessCard(onOpen: () -> Unit) {
    val s = LocalSoft.current
    CardBox {
        Column {
            Text("Name more apps", color = s.text, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
            Spacer(Modifier.height(4.dp))
            Text("When Android can't say which app made a lookup, Mycelium can guess from the app on screen. That needs " +
                "Usage access. Guesses are marked \"guessed\"; the rest stay \"Unknown app\".", color = s.muted, fontSize = 13.sp)
            TextButton(onClick = onOpen, contentPadding = PaddingValues(0.dp)) { Text("Open Usage access", color = s.accent) }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DetailSheet(t: Target, net: Network, running: Boolean, busy: Boolean, onDismiss: () -> Unit,
                act: ((android.content.Context) -> Unit) -> Unit) {
    val s = LocalSoft.current
    ModalBottomSheet(
        onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = s.surface, contentColor = s.text, scrimColor = Color.Black.copy(alpha = 0.35f),
        dragHandle = { BottomSheetDefaults.DragHandle(color = s.faint) },
    ) {
        Column(Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding().padding(start = 20.dp, end = 20.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)) {
            val a = animateFloatAsState(if (busy) 0.6f else 1f, label = "busy").value
            Column(Modifier.alpha(a), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                when (t) {
                    Target.Phone -> PhoneDetail(net)
                    is Target.App -> AppDetail(t.key, net, busy, act)
                    is Target.Company -> CompanyDetail(t.name, net, busy, act)
                }
            }
            if (!running) Text("Blocking takes effect while monitoring is on.", color = s.muted, fontSize = 13.sp)
            Text("Blocking applies to new connections. An app that is already connected may keep working until it reconnects.",
                color = s.faint, fontSize = 12.sp)
        }
    }
}

@Composable
private fun SheetTitle(title: String, sub: String) {
    val s = LocalSoft.current
    Column {
        Text(title, color = s.text, fontSize = 24.sp, fontWeight = FontWeight.Bold, modifier = Modifier.semantics { heading() })
        Text(sub, color = s.muted, fontSize = 14.sp)
    }
}

@Composable
private fun PhoneDetail(net: Network) {
    val s = LocalSoft.current
    SheetTitle("This phone", "Last 24 hours")
    Row(Modifier.fillMaxWidth()) {
        Stat("Lookups", fmt(net.lookups), s.text, Modifier.weight(1f))
        Stat("Tracker lookups", fmt(net.trackerLookups), s.danger, Modifier.weight(1f))
        Stat("Companies", fmt(net.companyCount), s.accent, Modifier.weight(1f))
    }
    Text("Every app on this phone is routed through Mycelium's local VPN, which records each DNS lookup: the domain, " +
        "the time and, when Android can tell, the app that asked. Apps with their own secure DNS or fixed server addresses " +
        "are not seen.", color = s.muted, fontSize = 14.sp)
}

@Composable
private fun CompanyDetail(name: String, net: Network, busy: Boolean, act: ((android.content.Context) -> Unit) -> Unit) {
    val s = LocalSoft.current
    val c = net.allCompanies.firstOrNull { it.name == name }
    if (c == null) { SheetTitle(name, "No lookups in the last 24 hours."); return }
    val byKey = net.allApps.associateBy { it.key }
    SheetTitle(c.name, "${categoryName(c.category)} tracker · last 24 hours")
    Row(Modifier.fillMaxWidth()) {
        Stat("Lookups", fmt(c.hits), s.text, Modifier.weight(1f))
        Stat("Apps", fmt(c.apps), s.accent, Modifier.weight(1f))
        Stat("Blocked", fmt(c.blockedHits), s.good, Modifier.weight(1f))
    }
    if (c.blockedEverywhere) Pill("Blocked everywhere · Unblock", s.good, s.goodBg, enabled = !busy) { act { Engine.unblock(it, c.name) } }
    else Pill("Block everywhere", s.danger, s.dangerBg, enabled = !busy) { act { Engine.block(it, c.name) } }
    HorizontalDivider(color = s.separator)
    Text("Apps that contacted ${c.name}", color = s.text, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
    for (st in net.allStrands.filter { it.company == name }) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            val app = byKey[st.app]
            Text(appName(app, st.app), color = if (st.app.isEmpty() || app?.mostlyGuessed == true) s.muted else s.text,
                fontSize = 14.sp, modifier = Modifier.weight(1f))
            if (st.cut && !c.blockedEverywhere) Text("blocked here · ", color = s.good, fontSize = 13.sp)
            Text(fmt(st.hits), color = s.muted, fontSize = 14.sp)
        }
    }
}

@Composable
private fun AppDetail(key: String, net: Network, busy: Boolean, act: ((android.content.Context) -> Unit) -> Unit) {
    val s = LocalSoft.current
    val app = net.allApps.firstOrNull { it.key == key }
    val title = if (key.isEmpty()) "Unknown app" else app?.label ?: key
    SheetTitle(title, if (key.isEmpty()) "Lookups Android could not tie to an app" else key)
    if (app == null) { Text("No lookups in the last 24 hours.", color = s.muted, fontSize = 14.sp); return }
    Row(Modifier.fillMaxWidth()) {
        Stat("Lookups", fmt(app.lookups), s.text, Modifier.weight(1f))
        Stat("Tracker lookups", fmt(app.trackers), s.danger, Modifier.weight(1f))
    }
    when {
        app.unknown -> Text("Per-app blocking is not possible here. Block a company everywhere instead.", color = s.muted, fontSize = 13.sp)
        app.guessed > 0 -> Text("${fmt(app.guessed)} of ${fmt(app.lookups)} lookups were guessed from the app on screen." +
            if (!app.reliable) " Blocking only for this app is off because the app is not certain." else "", color = s.muted, fontSize = 13.sp)
    }
    HorizontalDivider(color = s.separator)
    val strands = net.allStrands.filter { it.app == key }
    if (strands.isEmpty()) Text("No tracker lookups from this app in the last 24 hours.", color = s.muted, fontSize = 14.sp)
    val everywhere = net.rules.filter { it.scope == "company" && it.pkg == "*" }.map { it.value }.toSet()
    val here = net.rules.filter { it.scope == "company" && it.pkg == key }.map { it.value }.toSet()
    for (st in strands) {
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(st.company, color = s.text, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
            Text("${categoryName(st.category)} · ${fmt(st.hits)} lookups" + if (st.blockedHits > 0) " · ${fmt(st.blockedHits)} blocked" else "",
                color = s.muted, fontSize = 13.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (st.company in everywhere) {
                    Pill("Blocked everywhere · Unblock", s.good, s.goodBg, enabled = !busy) { act { Engine.unblock(it, st.company) } }
                } else {
                    if (app.reliable) {
                        if (st.company in here) Pill("Blocked here · Unblock", s.good, s.goodBg, enabled = !busy) { act { Engine.unblock(it, st.company, key) } }
                        else Pill("Block in this app", s.text, s.neutralBg, enabled = !busy) { act { Engine.block(it, st.company, key) } }
                    }
                    Pill("Block everywhere", s.danger, s.dangerBg, enabled = !busy) { act { Engine.block(it, st.company) } }
                }
            }
        }
    }
}
