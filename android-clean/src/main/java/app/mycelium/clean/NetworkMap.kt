package app.mycelium.clean

import android.os.SystemClock
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

sealed interface Target {
    data object Phone : Target
    data class App(val key: String) : Target
    data class Company(val name: String) : Target
}

private class Pulse(val app: String, val company: String?, val blocked: Boolean, val start: Long)

private const val SPOKE_MS = 420f
private const val STRAND_MS = 720f
private const val FADE_MS = 300f
private const val PULSE_MS = (SPOKE_MS + STRAND_MS + FADE_MS).toLong()
private const val CUT_A = 0.42f
private const val CUT_B = 0.58f

private class Curve(val path: Path, val width: Float, cut: Boolean) {
    private val measure = PathMeasure().apply { setPath(path, false) }
    val length = measure.length
    val cutA: Path? = if (cut) segment(0f, CUT_A) else null
    val cutB: Path? = if (cut) segment(CUT_B, 1f) else null

    fun segment(from: Float, to: Float): Path = Path().also { measure.getSegment(length * from, length * to, it, true) }
    fun at(f: Float): Offset = measure.getPosition(length * f.coerceIn(0f, 1f))
}

private class AppNode(val app: MapApp, val c: Offset, val angle: Double, val label: TextLayoutResult,
                      val guess: TextLayoutResult?, val initial: TextLayoutResult)
private class CompanyNode(val company: MapCompany, val rect: Rect, val label: TextLayoutResult, val dot: Color)
private class MapLayout(
    val phone: Offset, val phoneLabel: TextLayoutResult, val apps: List<AppNode>, val companies: List<CompanyNode>,
    val spokes: Map<String, Curve>, val strands: List<Pair<Strand, Curve>>, val strandByKey: Map<String, Curve>,
)

private fun key(app: String, company: String) = "$app\u0000$company"

private fun TextMeasurer.line(text: String, style: TextStyle, maxPx: Int): TextLayoutResult {
    val full = measure(text, style, maxLines = 1, softWrap = false)
    return if (full.size.width <= maxPx) full
    else measure(text, style, overflow = TextOverflow.Ellipsis, maxLines = 1, constraints = Constraints(maxWidth = maxPx))
}

private fun bend(a: Offset, b: Offset, k: Float): Path {
    val mid = (a + b) / 2f
    val d = b - a
    val ctl = mid + Offset(-d.y, d.x) * k
    return Path().apply { moveTo(a.x, a.y); quadraticTo(ctl.x, ctl.y, b.x, b.y) }
}

private fun Density.weight(v: Long, max: Long, lo: Dp, hi: Dp): Float {
    val f = if (max <= 0) 0f else (ln(1.0 + v) / ln(1.0 + max)).toFloat()
    return lo.toPx() + (hi.toPx() - lo.toPx()) * f
}

private fun norm(a: Double): Double = ((a % (2 * PI)) + 2 * PI) % (2 * PI)

private fun buildLayout(net: Network, w: Float, h: Float, d: Density, tm: TextMeasurer, s: Soft, colors: Map<String, Color>): MapLayout = with(d) {
    val phone = Offset(w / 2, h / 2)
    val n = max(net.apps.size, 1)
    val small = TextStyle(color = s.muted, fontSize = 11.sp)
    val apps = net.apps.mapIndexed { i, a ->
        val ang = -PI / 2 + i * 2 * PI / n
        val c = Offset(phone.x + w * 0.29f * cos(ang).toFloat(), phone.y + h * 0.235f * sin(ang).toFloat())
        AppNode(
            a, c, ang, tm.line(a.label, small.copy(color = if (a.unknown) s.muted else s.text), 66.dp.roundToPx()),
            if (a.mostlyGuessed) tm.line("guessed", small.copy(color = s.faint, fontSize = 10.sp), 66.dp.roundToPx()) else null,
            tm.line(if (a.unknown) "?" else a.label.take(1).uppercase(), TextStyle(color = s.text, fontSize = 15.sp, fontWeight = FontWeight.SemiBold), 40.dp.roundToPx()),
        )
    }
    val appAngle = apps.associate { it.app.key to it.angle }
    val mean = net.companies.associate { c ->
        var x = 0.0
        var y = 0.0
        for (st in net.strands) if (st.company == c.name) appAngle[st.app]?.let { x += st.hits * cos(it); y += st.hits * sin(it) }
        c.name to norm(atan2(y, x))
    }
    val sorted = net.companies.sortedBy { mean.getValue(it.name) }
    val step = 2 * PI / max(sorted.size, 1)
    var ox = 0.0
    var oy = 0.0
    sorted.forEachIndexed { j, c -> val diff = mean.getValue(c.name) - j * step; ox += cos(diff); oy += sin(diff) }
    val offset = if (sorted.isEmpty()) -PI / 2 else atan2(oy, ox)
    val pillStyle = TextStyle(color = s.text, fontSize = 12.sp, fontWeight = FontWeight.Medium)
    val padH = 10.dp.toPx()
    val pillH = 26.dp.toPx()
    val dotD = 6.dp.toPx()
    val gap = 6.dp.toPx()
    val edge = 2.dp.toPx()
    val companies = sorted.mapIndexed { j, c ->
        val label = tm.line(c.name, pillStyle, 86.dp.roundToPx())
        val pw = padH * 2 + dotD + gap + label.size.width
        val ang = offset + j * step
        val x = (phone.x + (w / 2 - 46.dp.toPx()) * cos(ang).toFloat()).coerceIn(pw / 2 + edge, w - pw / 2 - edge)
        val y = (phone.y + (h / 2 - pillH) * sin(ang).toFloat()).coerceIn(pillH / 2 + edge, h - pillH / 2 - edge)
        CompanyNode(c, Rect(x - pw / 2, y - pillH / 2, x + pw / 2, y + pillH / 2), label,
            colors[c.category] ?: colors["tracker"] ?: s.danger)
    }
    val maxLookups = net.apps.maxOfOrNull { it.lookups } ?: 1L
    val spokes = apps.associate { it.app.key to Curve(bend(phone, it.c, 0.06f), weight(it.app.lookups, maxLookups, 0.8.dp, 2.dp), false) }
    val appPos = apps.associate { it.app.key to it.c }
    val compPos = companies.associate { it.company.name to it.rect.center }
    val maxHits = net.strands.maxOfOrNull { it.hits } ?: 1L
    val strands = net.strands.mapNotNull { st ->
        val a = appPos[st.app] ?: return@mapNotNull null
        val c = compPos[st.company] ?: return@mapNotNull null
        val k = if ((key(st.app, st.company).hashCode() and 1) == 0) 0.16f else -0.16f
        st to Curve(bend(a, c, k), weight(st.hits, maxHits, 1.dp, 3.2.dp), st.cut)
    }
    MapLayout(phone, tm.line("This phone", TextStyle(color = s.muted, fontSize = 11.sp, fontWeight = FontWeight.Medium), 90.dp.roundToPx()),
        apps, companies, spokes, strands, strands.associate { key(it.first.app, it.first.company) to it.second })
}

/** Phone in the centre, top apps on the inner ring, tracker companies outside, one glowing thread per app-company pair. */
@Composable
fun NetworkMap(net: Network, running: Boolean, selected: Target?, onTap: (Target) -> Unit, modifier: Modifier = Modifier) {
    val s = LocalSoft.current
    val ctx = LocalContext.current
    val density = LocalDensity.current
    val tm = rememberTextMeasurer(cacheSize = 64)
    var size by remember { mutableStateOf(IntSize.Zero) }
    var colors by remember { mutableStateOf<Map<String, Color>>(emptyMap()) }
    LaunchedEffect(Unit) { colors = withContext(Dispatchers.IO) { runCatching { Engine.signalColors(ctx) }.getOrDefault(emptyMap()) } }
    val icons = remember { mutableStateMapOf<String, ImageBitmap>() }
    LaunchedEffect(net.apps) {
        for (a in net.apps) if (a.key !in icons) withContext(Dispatchers.IO) { Engine.icon(ctx, a.key) }?.let { icons[a.key] = it }
    }
    val layout = remember(net, size, colors) {
        if (size.width == 0) null else buildLayout(net, size.width.toFloat(), size.height.toFloat(), density, tm, s, colors)
    }

    val appear = remember { Animatable(if (s.reduceMotion) 1f else 0f) }
    LaunchedEffect(net.apps.isNotEmpty()) {
        if (net.apps.isNotEmpty() && appear.value < 1f) appear.animateTo(1f, tween(1100, easing = FastOutSlowInEasing))
    }
    val breath: State<Float> = if (running && !s.reduceMotion) {
        rememberInfiniteTransition(label = "breath").animateFloat(
            0.72f, 1f, infiniteRepeatable(tween(3600, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "breath",
        )
    } else remember { mutableFloatStateOf(1f) }

    val pulses = remember { mutableStateListOf<Pulse>() }
    var clock by remember { mutableLongStateOf(0L) }
    val onMap by rememberUpdatedState(net.apps.map { it.key }.toSet())
    LaunchedEffect(Unit) {
        Engine.hits.collect { h ->
            if (h.app !in onMap) return@collect
            if (pulses.size >= 32) pulses.removeAt(0)
            pulses.add(Pulse(h.app, h.company, h.blocked, SystemClock.uptimeMillis()))
        }
    }
    val active by remember { derivedStateOf { pulses.isNotEmpty() } }
    LaunchedEffect(active) {
        while (pulses.isNotEmpty()) {
            withFrameMillis { }
            clock = SystemClock.uptimeMillis()
            pulses.removeAll { clock - it.start > PULSE_MS }
        }
    }

    val a11y = "Network map: ${net.apps.size} apps and ${net.companies.size} tracker companies. " +
        net.companies.joinToString("; ") { "${it.name}, ${it.hits} lookups" + if (it.blockedEverywhere) ", blocked" else "" }
    Canvas(
        modifier.fillMaxWidth().aspectRatio(1f / 1.2f)
            .onSizeChanged { size = it }
            .semantics { contentDescription = a11y }
            .pointerInput(layout) {
                detectTapGestures { p -> layout?.let { hit(it, p, this) }?.let(onTap) }
            },
    ) {
        val l = layout ?: return@Canvas
        drawBackdrop(l, s)
        drawThreads(l, s, selected, appear.value, breath.value)
        drawPulses(l, s, pulses, clock)
        drawNodes(l, s, selected, icons, appear.value)
    }
}

private fun hit(l: MapLayout, p: Offset, d: Density): Target? = with(d) {
    l.companies.firstOrNull { it.rect.inflate(6.dp.toPx()).contains(p) }?.let { return Target.Company(it.company.name) }
    l.apps.minByOrNull { (it.c - p).getDistance() }?.takeIf { (it.c - p).getDistance() < 32.dp.toPx() }
        ?.let { return Target.App(it.app.key) }
    if ((l.phone - p).getDistance() < 36.dp.toPx()) Target.Phone else null
}

private fun focus(selected: Target?, app: String, company: String?): Float = when (selected) {
    null, Target.Phone -> 1f
    is Target.App -> if (selected.key == app) 1f else 0.16f
    is Target.Company -> if (company != null && selected.name == company) 1f else 0.16f
}

private fun DrawScope.drawBackdrop(l: MapLayout, s: Soft) {
    val r = size.minDimension * 0.62f
    drawCircle(Brush.radialGradient(listOf(s.accentDeep.copy(alpha = 0.20f), Color.Transparent), l.phone, r), r, l.phone)
    val dash = PathEffect.dashPathEffect(floatArrayOf(1.5.dp.toPx(), 7.dp.toPx()))
    for ((fx, fy) in listOf(0.29f to 0.235f, 0.5f - 46.dp.toPx() / size.width to 0.5f - 26.dp.toPx() / size.height)) {
        val rx = size.width * fx
        val ry = size.height * fy
        drawOval(s.faint.copy(alpha = 0.5f), Offset(l.phone.x - rx, l.phone.y - ry), Size(rx * 2, ry * 2),
            style = Stroke(1.dp.toPx(), pathEffect = dash))
    }
}

private fun DrawScope.drawThreads(l: MapLayout, s: Soft, selected: Target?, grow: Float, breath: Float) {
    val spokeGrow = min(1f, grow * 2f)
    for (a in l.apps) {
        val cv = l.spokes[a.app.key] ?: continue
        val alpha = if (selected is Target.App && selected.key != a.app.key) 0.3f else 1f
        val p = if (spokeGrow < 1f) cv.segment(0f, spokeGrow) else cv.path
        drawPath(p, s.thread.copy(alpha = 0.08f * alpha * breath), style = Stroke(cv.width * 5, cap = StrokeCap.Round))
        drawPath(p, s.thread.copy(alpha = 0.32f * alpha), style = Stroke(cv.width, cap = StrokeCap.Round))
    }
    val strandGrow = ((grow - 0.35f) / 0.65f).coerceIn(0f, 1f)
    if (strandGrow <= 0f) return
    val dotR = 2.2.dp.toPx()
    for ((st, cv) in l.strands) {
        val alpha = focus(selected, st.app, st.company)
        if (st.cut) {
            if (strandGrow < 1f) continue
            drawPath(cv.cutA!!, s.danger.copy(alpha = 0.6f * alpha), style = Stroke(cv.width, cap = StrokeCap.Round))
            drawPath(cv.cutB!!, s.danger.copy(alpha = 0.28f * alpha), style = Stroke(cv.width, cap = StrokeCap.Round,
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 4.dp.toPx()))))
            drawCircle(s.danger.copy(alpha = alpha), dotR, cv.at(CUT_A))
            drawCircle(s.danger.copy(alpha = 0.5f * alpha), dotR * 0.8f, cv.at(CUT_B))
        } else {
            val p = if (strandGrow < 1f) cv.segment(0f, strandGrow) else cv.path
            drawPath(p, s.thread.copy(alpha = 0.10f * alpha * breath), style = Stroke(cv.width * 5, cap = StrokeCap.Round))
            drawPath(p, s.thread.copy(alpha = (0.45f + 0.35f * breath) * alpha), style = Stroke(cv.width, cap = StrokeCap.Round))
        }
    }
}

private fun DrawScope.spark(at: Offset, color: Color, alpha: Float) {
    drawCircle(color.copy(alpha = 0.22f * alpha), 9.dp.toPx(), at)
    drawCircle(color.copy(alpha = 0.95f * alpha), 2.8.dp.toPx(), at)
    drawCircle(Color.White.copy(alpha = 0.85f * alpha), 1.2.dp.toPx(), at)
}

private fun ease(t: Float): Float = 1f - (1f - t) * (1f - t)

private fun DrawScope.drawPulses(l: MapLayout, s: Soft, pulses: List<Pulse>, clock: Long) {
    for (p in pulses) {
        val t = (clock - p.start).toFloat()
        if (t < 0f) continue
        val spoke = l.spokes[p.app] ?: continue
        val color = if (p.blocked) s.danger else s.thread
        if (s.reduceMotion) {   // no travel: a short glow at the app
            val node = l.apps.firstOrNull { it.app.key == p.app } ?: continue
            spark(node.c, color, 1f - t / PULSE_MS)
            continue
        }
        if (t < SPOKE_MS) { spark(spoke.at(ease(t / SPOKE_MS)), s.thread, 1f); continue }
        val strand = p.company?.let { l.strandByKey[key(p.app, it)] }
        val u = (t - SPOKE_MS) / STRAND_MS
        if (strand == null) {   // benign lookup or company off the map: a ring at the app
            val node = l.apps.firstOrNull { it.app.key == p.app } ?: continue
            val f = (u * STRAND_MS / (STRAND_MS + FADE_MS)).coerceIn(0f, 1f)
            drawCircle(color.copy(alpha = 0.5f * (1f - f)), 20.dp.toPx() + 10.dp.toPx() * f, node.c, style = Stroke(1.5.dp.toPx()))
            continue
        }
        val end = if (p.blocked) CUT_A else 1f
        if (u < 1f) spark(strand.at(ease(u) * end), color, 1f)
        else spark(strand.at(end), color, 1f - ((t - SPOKE_MS - STRAND_MS) / FADE_MS).coerceIn(0f, 1f))
    }
}

private fun DrawScope.drawNodes(l: MapLayout, s: Soft, selected: Target?, icons: Map<String, ImageBitmap>, grow: Float) {
    val nodeAlpha = ((grow - 0.15f) / 0.5f).coerceIn(0f, 1f)
    // companies
    val padH = 10.dp.toPx()
    val dotD = 6.dp.toPx()
    for (c in l.companies) {
        val alpha = nodeAlpha * focus(selected, "", c.company.name).let {
            if (selected is Target.App) (if (l.strands.any { (st, _) -> st.app == selected.key && st.company == c.company.name }) 1f else 0.3f) else it
        }
        val on = selected is Target.Company && selected.name == c.company.name
        val blocked = c.company.blockedEverywhere
        val r = CornerRadius(c.rect.height / 2)
        drawRoundRect(s.raised.copy(alpha = nodeAlpha), c.rect.topLeft, c.rect.size, r)
        drawRoundRect((if (blocked) s.danger else if (on) s.accent else s.thread).copy(alpha = (if (on || blocked) 0.9f else 0.28f) * alpha),
            c.rect.topLeft, c.rect.size, r, style = Stroke(if (on) 1.6.dp.toPx() else 1.dp.toPx()))
        drawCircle((if (blocked) s.danger else c.dot).copy(alpha = alpha), dotD / 2, Offset(c.rect.left + padH + dotD / 2, c.rect.center.y))
        drawText(c.label, topLeft = Offset(c.rect.left + padH + dotD + 6.dp.toPx(), c.rect.center.y - c.label.size.height / 2f), alpha = alpha)
    }
    // apps
    val r = 19.dp.toPx()
    val ir = 15.dp.toPx()
    for (a in l.apps) {
        val alpha = nodeAlpha * if (selected is Target.App && selected.key != a.app.key) 0.35f else 1f
        val on = selected is Target.App && selected.key == a.app.key
        drawCircle(s.bg.copy(alpha = nodeAlpha), r + 4.dp.toPx(), a.c)
        drawCircle(s.raised.copy(alpha = nodeAlpha), r, a.c)
        val ring = when { on -> s.accent; a.app.trackers > 0 -> s.thread.copy(alpha = 0.55f); else -> s.faint }
        drawCircle(ring.copy(alpha = ring.alpha * alpha), r, a.c, style = Stroke(if (on) 1.8.dp.toPx() else 1.2.dp.toPx(),
            pathEffect = if (a.app.mostlyGuessed || a.app.unknown) PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 3.dp.toPx())) else null))
        val icon = icons[a.app.key]
        if (icon != null) {
            drawImage(icon, IntOffset.Zero, IntSize(icon.width, icon.height),
                IntOffset((a.c.x - ir).toInt(), (a.c.y - ir).toInt()), IntSize((ir * 2).toInt(), (ir * 2).toInt()), alpha = alpha)
        } else {
            drawText(a.initial, topLeft = a.c - Offset(a.initial.size.width / 2f, a.initial.size.height / 2f), alpha = alpha)
        }
        var y = a.c.y + r + 3.dp.toPx()
        drawText(a.label, topLeft = Offset(a.c.x - a.label.size.width / 2f, y), alpha = alpha)
        a.guess?.let { y += a.label.size.height; drawText(it, topLeft = Offset(a.c.x - it.size.width / 2f, y), alpha = alpha) }
    }
    // this phone
    val p = l.phone
    drawCircle(s.accentDeep.copy(alpha = 0.28f), 30.dp.toPx(), p)
    drawCircle(s.raised, 24.dp.toPx(), p)
    drawCircle(s.accent.copy(alpha = if (selected == Target.Phone) 1f else 0.7f), 24.dp.toPx(), p, style = Stroke(1.5.dp.toPx()))
    val bw = 13.dp.toPx()
    val bh = 21.dp.toPx()
    drawRoundRect(s.accent, Offset(p.x - bw / 2, p.y - bh / 2), Size(bw, bh), CornerRadius(3.dp.toPx()), style = Stroke(1.6.dp.toPx()))
    drawCircle(s.accent, 1.2.dp.toPx(), Offset(p.x, p.y + bh / 2 - 3.dp.toPx()))
    drawText(l.phoneLabel, topLeft = Offset(p.x - l.phoneLabel.size.width / 2f, p.y + 32.dp.toPx()))
}
