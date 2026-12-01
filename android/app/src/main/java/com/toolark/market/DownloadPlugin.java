package com.toolark.market;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;
import java.util.UUID;

/**
 * 应用内下载 + 安装 APK。
 * - 下载到应用外部私有目录（无需存储权限）
 * - 通过 notifyListeners("downloadProgress") 回传进度
 * - 安装走 FileProvider content:// URI（Android 7+ 必需）
 */
@CapacitorPlugin(name = "ToolarkDownload")
public class DownloadPlugin extends Plugin {

    private static final String TAG = "ToolarkDownload";
    private volatile boolean cancelled = false;

    /** 下载 APK，完成后 resolve 返回本地路径；进度通过事件回传 */
    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.isEmpty()) {
            call.reject("url is required");
            return;
        }
        String rawName = call.getString("fileName", "download.apk");
        // 清理文件名，避免路径穿越与非法字符
        String safeName = rawName.replaceAll("[^a-zA-Z0-9._-]", "_");
        // 防止以点开头（隐藏文件/路径穿越风险）
        while (safeName.startsWith(".")) safeName = safeName.substring(1);
        if (safeName.isEmpty()) safeName = "download";
        if (!safeName.toLowerCase(Locale.ROOT).endsWith(".apk")) safeName += ".apk";
        final String fileName = safeName;

        // 新下载开始：重置取消标志（Web 层同一时刻只允许一个下载）
        cancelled = false;
        call.setKeepAlive(true);

        new Thread(() -> doDownload(call, url, fileName), "toolark-download").start();
    }

    private void doDownload(PluginCall call, String urlStr, String fileName) {
        File dir = new File(getContext().getExternalFilesDir(null), "downloads");
        if (!dir.exists() && !dir.mkdirs()) {
            rejectOnUi(call, "无法创建下载目录");
            return;
        }
        File target = new File(dir, fileName);
        File temp = new File(dir, fileName + "." + UUID.randomUUID() + ".part");

        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(20000);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("User-Agent", "Toolark Android");
            conn.connect();

            int status = conn.getResponseCode();
            if (status < 200 || status >= 300) {
                rejectOnUi(call, "下载失败 HTTP " + status);
                return;
            }

            long total = conn.getContentLengthLong();
            byte[] buf = new byte[8192];
            long received = 0;
            long lastNotify = 0;

            try (InputStream in = new BufferedInputStream(conn.getInputStream());
                 FileOutputStream out = new FileOutputStream(temp)) {
                int read;
                while ((read = in.read(buf)) != -1) {
                    if (cancelled) {
                        safeDelete(temp);
                        rejectOnUi(call, "已取消");
                        return;
                    }
                    out.write(buf, 0, read);
                    received += read;
                    long now = System.currentTimeMillis();
                    // 每 120ms 回传一次，避免事件洪泛
                    if (now - lastNotify > 120) {
                        notifyProgress(received, total);
                        lastNotify = now;
                    }
                }
            }

            if (cancelled) {
                safeDelete(temp);
                rejectOnUi(call, "已取消");
                return;
            }
            if (target.exists() && !target.delete()) {
                safeDelete(temp);
                rejectOnUi(call, "无法覆盖旧文件");
                return;
            }
            // 只保留最近 3 个 APK，避免长期堆积占用存储
            File[] old = dir.listFiles((d, n) -> n.toLowerCase(Locale.ROOT).endsWith(".apk"));
            if (old != null && old.length > 3) {
                java.util.Arrays.sort(old, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
                for (int i = 3; i < old.length; i++) safeDelete(old[i]);
            }
            if (!temp.renameTo(target)) {
                safeDelete(temp);
                rejectOnUi(call, "无法保存文件");
                return;
            }

            notifyProgress(received, total);
            JSObject ret = new JSObject();
            ret.put("path", target.getAbsolutePath());
            ret.put("size", received);
            resolveOnUi(call, ret);
        } catch (Exception e) {
            Log.e(TAG, "download failed", e);
            safeDelete(temp);
            rejectOnUi(call, "下载失败：" + e.getMessage());
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    /** 取消当前下载 */
    @PluginMethod
    public void cancel(PluginCall call) {
        cancelled = true;
        JSObject ret = new JSObject();
        ret.put("cancelled", true);
        call.resolve(ret);
    }

    /** 删除本地文件（校验失败时清理） */
    @PluginMethod
    public void removeFile(PluginCall call) {
        String path = call.getString("path");
        if (path == null || path.isEmpty()) {
            call.reject("path is required");
            return;
        }
        safeDelete(new File(path));
        call.resolve();
    }

    /** 计算本地文件 SHA-256（供 Web 层校验下载完整性） */
    @PluginMethod
    public void sha256(PluginCall call) {
        String path = call.getString("path");
        if (path == null || path.isEmpty()) {
            call.reject("path is required");
            return;
        }
        File file = new File(path);
        if (!file.exists()) {
            call.reject("文件不存在");
            return;
        }
        new Thread(() -> {
            try (java.io.InputStream in = new java.io.FileInputStream(file)) {
                java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
                byte[] buf = new byte[8192];
                int read;
                while ((read = in.read(buf)) != -1) md.update(buf, 0, read);
                StringBuilder sb = new StringBuilder();
                for (byte b : md.digest()) sb.append(String.format("%02x", b));
                JSObject ret = new JSObject();
                ret.put("sha256", sb.toString());
                resolveOnUi(call, ret);
            } catch (Exception e) {
                rejectOnUi(call, "计算哈希失败：" + e.getMessage());
            }
        }, "toolark-sha256").start();
    }

    /** 检测是否允许安装未知来源应用（Android 8+） */
    @PluginMethod
    public void canInstall(PluginCall call) {
        JSObject ret = new JSObject();
        boolean can = Build.VERSION.SDK_INT < Build.VERSION_CODES.O
                || getContext().getPackageManager().canRequestPackageInstalls();
        ret.put("canInstall", can);
        call.resolve(ret);
    }

    /** 引导用户到"安装未知应用"设置页 */
    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        try {
            Intent intent = new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("无法打开设置：" + e.getMessage());
        }
    }

    /** 调用系统安装器安装已下载的 APK */
    @PluginMethod
    public void install(PluginCall call) {
        String path = call.getString("path");
        if (path == null || path.isEmpty()) {
            call.reject("path is required");
            return;
        }
        File file = new File(path);
        if (!file.exists()) {
            call.reject("文件不存在");
            return;
        }
        try {
            Uri uri;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                uri = FileProvider.getUriForFile(
                        getContext(), getContext().getPackageName() + ".fileprovider", file);
            } else {
                uri = Uri.fromFile(file);
            }
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("无法打开安装界面：" + e.getMessage());
        }
    }

    private void notifyProgress(long received, long total) {
        JSObject data = new JSObject();
        data.put("received", received);
        data.put("total", total);
        // -1 表示服务端未返回 Content-Length
        data.put("percent", total > 0 ? (int) (received * 100 / total) : -1);
        notifyListeners("downloadProgress", data);
    }

    private void resolveOnUi(PluginCall call, JSObject data) {
        getActivity().runOnUiThread(() -> call.resolve(data));
    }

    private void rejectOnUi(PluginCall call, String msg) {
        getActivity().runOnUiThread(() -> call.reject(msg));
    }

    private static void safeDelete(File f) {
        try { if (f.exists()) f.delete(); } catch (Exception ignored) { }
    }
}
