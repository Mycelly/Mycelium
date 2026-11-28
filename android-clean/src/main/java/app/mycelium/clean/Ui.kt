package app.mycelium.clean

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

fun fmt(v: Long): String = "%,d".format(v)
fun fmt(v: Int): String = "%,d".format(v)

fun categoryName(c: String): String = when (c) {
    "ads" -> "Ads"
    "analytics" -> "Analytics"
    "fingerprinting" -> "Fingerprinting"
    "social" -> "Social"
    else -> "Tracker"
}

fun appName(a: MapApp?, key: String): String = when {
    key.isEmpty() -> "Unknown app"
    a == null -> key.substringAfterLast('.')
    a.mostlyGuessed -> "${a.label} · guessed"
    else -> a.label
}

@Composable
fun CardBox(modifier: Modifier = Modifier, padding: Dp = 20.dp, content: @Composable () -> Unit) {
    val s = LocalSoft.current
    Surface(
        modifier = modifier.fillMaxWidth(), shape = RoundedCornerShape(28.dp), color = s.surface,
        border = BorderStroke(1.dp, s.separator),
    ) { Box(Modifier.padding(padding)) { content() } }
}

@Composable
fun Title(text: String, modifier: Modifier = Modifier) {
    val s = LocalSoft.current
    Text(text, color = s.text, fontSize = 22.sp, fontWeight = FontWeight.Bold, modifier = modifier.semantics { heading() })
}

@Composable
fun Eyebrow(text: String, color: Color = LocalSoft.current.muted) {
    Text(text.uppercase(), color = color, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 1.2.sp)
}

@Composable
fun Pill(text: String, fg: Color, bg: Color, enabled: Boolean = true, onClick: (() -> Unit)? = null) {
    val m = Modifier.clip(RoundedCornerShape(50)).background(bg)
        .let { if (onClick != null && enabled) it.clickable(role = Role.Button, onClick = onClick) else it }
        .padding(horizontal = 14.dp, vertical = 8.dp)
    Text(text, color = if (enabled) fg else fg.copy(alpha = 0.4f), fontSize = 14.sp, fontWeight = FontWeight.Medium, modifier = m)
}

@Composable
fun Stat(label: String, value: String, color: Color, modifier: Modifier = Modifier) {
    val s = LocalSoft.current
    Column(modifier) {
        Text(value, color = color, fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
        Text(label, color = s.muted, fontSize = 12.sp)
    }
}

/** Thin line with a soft fill; real hourly values only. */
@Composable
fun Sparkline(values: List<Long>, color: Color, modifier: Modifier = Modifier) {
    Canvas(modifier.fillMaxWidth().height(44.dp)) {
        if (values.size < 2) return@Canvas
        val max = (values.maxOrNull() ?: 0L).coerceAtLeast(1L).toFloat()
        val dx = size.width / (values.size - 1)
        val pad = 2.dp.toPx()
        fun y(v: Long) = size.height - pad - (size.height - 2 * pad) * (v / max)
        val line = Path().apply {
            values.forEachIndexed { i, v -> if (i == 0) moveTo(0f, y(v)) else lineTo(i * dx, y(v)) }
        }
        val fill = Path().apply { addPath(line); lineTo(size.width, size.height); lineTo(0f, size.height); close() }
        drawPath(fill, Brush.verticalGradient(listOf(color.copy(alpha = 0.22f), Color.Transparent)))
        drawPath(line, color, style = Stroke(1.6.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
        drawCircle(color, 2.5.dp.toPx(), Offset((values.size - 1) * dx, y(values.last())))
    }
}
