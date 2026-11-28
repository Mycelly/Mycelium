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
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.mycelium.engine.MyceliumEngine
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { SoftTheme { Root() } }
    }
}

@Composable
private fun Root() {
    val state by MyceliumEngine.state.collectAsStateWithLifecycle()
    val vpn = remember(state) { JSONObject(state).optString("vpn") }
    NetworkScreen(vpn, rememberProtection(vpn))
}

/** Start/Stop for the whole app: watches every launchable app, asks for VPN consent when Android needs it. */
class Protection(val busy: Boolean, val message: String?, val toggle: () -> Unit)

private sealed interface StartResult {
    data object Started : StartResult
    data object NeedsConsent : StartResult
    data class Failed(val message: String) : StartResult
}

private suspend fun tryStart(ctx: Context): StartResult = withContext(Dispatchers.IO) {
    if (Engine.watchAll(ctx) == 0) return@withContext StartResult.Failed("No apps found to monitor.")
    val r = Engine.start(ctx)
    when {
        r.optBoolean("ok") -> StartResult.Started
        r.optBoolean("needs_consent") -> StartResult.NeedsConsent
        else -> StartResult.Failed("Could not start monitoring (${r.optString("error", "unknown error")}).")
    }
}

@Composable
fun rememberProtection(vpn: String): Protection {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }

    val consent = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        if (r.resultCode != Activity.RESULT_OK) {
            busy = false
            message = "Android needs your OK to start monitoring."
            return@rememberLauncherForActivityResult
        }
        scope.launch {
            message = (tryStart(ctx) as? StartResult.Failed)?.message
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
        }
    }

    val notifications = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { begin() }

    return Protection(busy, message) {
        if (vpn == "running") {
            scope.launch { busy = true; withContext(Dispatchers.IO) { Engine.stop(ctx) }; busy = false }
        } else {
            val ask = Build.VERSION.SDK_INT >= 33 &&
                ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            if (ask) notifications.launch(Manifest.permission.POST_NOTIFICATIONS) else begin()
        }
    }
}
