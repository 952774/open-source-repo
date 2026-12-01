package com.toolark.market;

import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.util.DisplayMetrics;
import android.view.View;
import android.view.Window;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * ToolArk 主 Activity
 * - 沉浸式状态栏：内容延伸到状态栏下方，由 Web 层 safe-area-inset 避让
 * - 状态栏图标明暗跟随系统深色模式
 * - 物理返回键：优先让 Web 层 pop 详情页 / 分类页，无栈时退出
 */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        // 自定义插件必须在 super.onCreate() 之前注册：
        // BridgeActivity.onCreate 内部就会创建 Bridge 并读取已注册插件，
        // 之后再 registerPlugin 不会生效（表现为 "plugin is not implemented"）。
        registerPlugin(NavigationPlugin.class);
        registerPlugin(AppsPlugin.class);
        registerPlugin(DownloadPlugin.class);

        super.onCreate(savedInstanceState);
        applyImmersiveStatusBar();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        applyImmersiveStatusBar();
    }

    /** 沉浸式：透明状态栏 + 按主题设置图标明暗 */
    private void applyImmersiveStatusBar() {
        Window window = getWindow();
        if (window == null) return;
        View decor = window.getDecorView();

        decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        window.setStatusBarColor(Color.TRANSPARENT);

        boolean dark = (getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        int flags = decor.getSystemUiVisibility();
        if (dark) {
            flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        } else {
            flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        }
        decor.setSystemUiVisibility(flags);

        // 把状态栏高度注入 Web 层，CSS 用 env(safe-area-inset-top, var(--status-h)) 兜底
        int statusBarHeight = 0;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            int id = getResources().getIdentifier("status_bar_height", "dimen", "android");
            if (id > 0) statusBarHeight = getResources().getDimensionPixelSize(id);
        }
        final int h = statusBarHeight;
        decor.post(() -> {
            if (getBridge() != null) {
                getBridge().eval(
                        "document.documentElement.style.setProperty('--status-h', '" + h + "px')", null);
            }
        });
    }

    /** 物理返回键：先让 Web 层 pop 页面栈 */
    @Override
    public void onBackPressed() {
        if (getBridge() != null) {
            getBridge().eval("window.toolarkBack && window.toolarkBack()", null);
            return;
        }
        super.onBackPressed();
    }

    /** 供 Web 层调用：确认无页面栈时退出 */
    @CapacitorPlugin(name = "ToolarkNav")
    public static class NavigationPlugin extends Plugin {
        @PluginMethod
        public void exitIfIdle(PluginCall call) {
            if (call.getBoolean("idle", false)) {
                getActivity().runOnUiThread(() -> getActivity().finish());
            }
            call.resolve();
        }
    }
}
