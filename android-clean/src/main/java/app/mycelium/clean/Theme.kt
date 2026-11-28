package app.mycelium.clean

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

/** Soft tokens from mobile/src/theme/soft.ts. */
data class Soft(
    val dark: Boolean, val bg: Color, val surface: Color, val text: Color, val muted: Color, val faint: Color,
    val separator: Color, val accent: Color, val onAccent: Color, val danger: Color, val good: Color,
    val dangerBg: Color, val goodBg: Color, val neutralBg: Color,
)

private val Light = Soft(
    dark = false, bg = Color(0xFFF4F3EF), surface = Color.White, text = Color(0xFF17171A), muted = Color(0xFF6C6C72),
    faint = Color(0xFFB8B8BD), separator = Color(0xFFECEBE6), accent = Color(0xFF5B5BD6), onAccent = Color.White,
    danger = Color(0xFFE5484D), good = Color(0xFF2F9E5B), dangerBg = Color(0x1AE5484D), goodBg = Color(0x1A2F9E5B),
    neutralBg = Color(0xFFEFEEE9),
)

private val Dark = Soft(
    dark = true, bg = Color(0xFF0B0B0D), surface = Color(0xFF18181B), text = Color(0xFFF2F2F4), muted = Color(0xFF9B9BA1),
    faint = Color(0xFF4B4B51), separator = Color(0xFF26262A), accent = Color(0xFF8B8AFC), onAccent = Color(0xFF0B0B0D),
    danger = Color(0xFFFF6B6F), good = Color(0xFF3DD68C), dangerBg = Color(0x29FF6B6F), goodBg = Color(0x293DD68C),
    neutralBg = Color(0xFF26262B),
)

val LocalSoft = staticCompositionLocalOf { Light }

@Composable
fun SoftTheme(content: @Composable () -> Unit) {
    val s = if (isSystemInDarkTheme()) Dark else Light
    val scheme = if (s.dark) {
        darkColorScheme(primary = s.accent, onPrimary = s.onAccent, background = s.bg, surface = s.surface,
            onBackground = s.text, onSurface = s.text, error = s.danger)
    } else {
        lightColorScheme(primary = s.accent, onPrimary = s.onAccent, background = s.bg, surface = s.surface,
            onBackground = s.text, onSurface = s.text, error = s.danger)
    }
    CompositionLocalProvider(LocalSoft provides s) { MaterialTheme(colorScheme = scheme, content = content) }
}
