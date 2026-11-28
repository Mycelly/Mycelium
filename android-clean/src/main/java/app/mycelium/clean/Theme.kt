package app.mycelium.clean

import android.content.Context
import android.provider.Settings
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext

/** Dark-first Soft violet tokens. Threads glow in [thread]; red = needs blocking or blocked-and-cut. */
data class Soft(
    val bg: Color, val surface: Color, val raised: Color, val text: Color, val muted: Color, val faint: Color,
    val separator: Color, val accent: Color, val accentDeep: Color, val onAccent: Color, val thread: Color,
    val danger: Color, val good: Color, val dangerBg: Color, val goodBg: Color, val accentBg: Color, val neutralBg: Color,
    val reduceMotion: Boolean,
)

private fun dark(reduceMotion: Boolean) = Soft(
    bg = Color(0xFF09080E), surface = Color(0xFF14121C), raised = Color(0xFF1C1A27), text = Color(0xFFF2F0F8),
    muted = Color(0xFF9C99AE), faint = Color(0xFF4C4960), separator = Color(0xFF262335), accent = Color(0xFFB69CFF),
    accentDeep = Color(0xFF7C5CFF), onAccent = Color(0xFF120E1F), thread = Color(0xFFC4B0FF),
    danger = Color(0xFFFF6B7D), good = Color(0xFF4ADE9B), dangerBg = Color(0x29FF6B7D), goodBg = Color(0x244ADE9B),
    accentBg = Color(0x29B69CFF), neutralBg = Color(0xFF242130), reduceMotion = reduceMotion,
)

val LocalSoft = staticCompositionLocalOf { dark(false) }

/** Android's "Remove animations" sets the animator scale to 0. */
fun reduceMotion(ctx: Context): Boolean =
    Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f

@Composable
fun SoftTheme(content: @Composable () -> Unit) {
    val ctx = LocalContext.current
    val s = remember { dark(reduceMotion(ctx)) }
    val scheme = darkColorScheme(
        primary = s.accent, onPrimary = s.onAccent, background = s.bg, surface = s.surface, surfaceContainer = s.raised,
        surfaceContainerLow = s.surface, surfaceContainerHigh = s.raised, onBackground = s.text, onSurface = s.text,
        onSurfaceVariant = s.muted, outline = s.separator, error = s.danger,
    )
    CompositionLocalProvider(LocalSoft provides s) { MaterialTheme(colorScheme = scheme, content = content) }
}
