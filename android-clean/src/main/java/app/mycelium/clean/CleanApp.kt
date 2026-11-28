package app.mycelium.clean

import android.app.Application
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import app.mycelium.engine.MyceliumEngine
import kotlin.concurrent.thread

/** Inits the engine and, while protection runs, adds newly installed launchable apps to the watch list. */
class CleanApp : Application() {
    override fun onCreate() {
        super.onCreate()
        MyceliumEngine.init(this)
        val filter = IntentFilter(Intent.ACTION_PACKAGE_ADDED).apply { addDataScheme("package") }
        registerReceiver(object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                if (intent.getBooleanExtra(Intent.EXTRA_REPLACING, false)) return
                val pkg = intent.data?.schemeSpecificPart ?: return
                if (!Engine.vpnRunning() || packageManager.getLaunchIntentForPackage(pkg) == null) return
                val pending = goAsync()
                thread(name = "watch-new-app") {
                    try { Engine.watch(applicationContext, pkg) } finally { pending.finish() }
                }
            }
        }, filter, RECEIVER_EXPORTED)
    }
}
