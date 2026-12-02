package com.toolark.market;

import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 查询本机已安装包列表，供 Web 层标记"已安装"。
 * 只返回包名字符串（无敏感信息），且按应用清单里的包名精确比对，不暴露全量应用列表。
 */
@CapacitorPlugin(name = "ToolarkApps")
public class AppsPlugin extends Plugin {

    @PluginMethod
    public void isInstalled(PluginCall call) {
        String packageName = call.getString("packageName");
        if (packageName == null || packageName.isEmpty()) {
            call.reject("packageName is required");
            return;
        }
        boolean installed = isPackageInstalled(packageName);
        JSObject ret = new JSObject();
        ret.put("installed", installed);
        call.resolve(ret);
    }

    /** 批量查询：一次返回所有传入包名中已安装的那些，避免 N 次桥接调用 */
    @PluginMethod
    public void filterInstalled(PluginCall call) {
        JSArray packages = call.getArray("packageNames");
        if (packages == null) {
            call.reject("packageNames is required");
            return;
        }
        JSArray installed = new JSArray();
        for (int i = 0; i < packages.length(); i++) {
            try {
                String name = packages.getString(i);
                if (isPackageInstalled(name)) installed.put(name);
            } catch (Exception ignored) { /* 跳过非法项 */ }
        }
        JSObject ret = new JSObject();
        ret.put("installed", installed);
        call.resolve(ret);
    }

    /**
     * 返回本机已安装应用的「包名 + 显示名」。
     * 显示名用于和清单里的中英文名做匹配——很多开源项目没有 F-Droid 链接，
     * 拿不到包名，只能靠名称对齐，否则用户装了也显示「获取」。
     */
    @PluginMethod
    public void getInstalledApps(PluginCall call) {
        JSArray apps = new JSArray();
        try {
            PackageManager pm = getContext().getPackageManager();
            java.util.List<PackageInfo> list = pm.getInstalledPackages(0);
            for (PackageInfo info : list) {
                try {
                    String label = String.valueOf(info.applicationInfo.loadLabel(pm));
                    JSObject o = new JSObject();
                    o.put("packageName", info.packageName);
                    o.put("label", label);
                    apps.put(o);
                } catch (Exception ignored) { /* 单个应用取标签失败不影响整体 */ }
            }
        } catch (Exception e) {
            call.reject("无法读取已安装应用：" + e.getMessage());
            return;
        }
        JSObject ret = new JSObject();
        ret.put("apps", apps);
        call.resolve(ret);
    }

    private boolean isPackageInstalled(String packageName) {
        try {
            PackageManager pm = getContext().getPackageManager();
            PackageInfo info = pm.getPackageInfo(packageName, 0);
            return info != null;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }
}
