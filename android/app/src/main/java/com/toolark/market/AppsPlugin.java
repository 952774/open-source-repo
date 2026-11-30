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
