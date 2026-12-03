package in.ac.iiitt.portal;

import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

@CapacitorPlugin(name = "PdfHelper")
public class PdfPlugin extends Plugin {
    private static final String ASSET_PATH = "public/docs/timetable-cse.pdf";
    private static final String FILE_NAME = "IIITT_CSE_Timetable.pdf";

    @PluginMethod
    public void openTimetablePdf(PluginCall call) {
        try {
            // 1. Copy bundled asset to cache for FileProvider viewing
            File cacheFile = new File(getContext().getCacheDir(), FILE_NAME);
            try (InputStream in = getContext().getAssets().open(ASSET_PATH);
                 FileOutputStream out = new FileOutputStream(cacheFile)) {
                byte[] buf = new byte[8192];
                int len;
                while ((len = in.read(buf)) > 0) {
                    out.write(buf, 0, len);
                }
            }

            // 2. Also save a copy into the user's Downloads folder (scoped storage on API 29+)
            boolean savedToDownloads = false;
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, FILE_NAME);
                    values.put(MediaStore.Downloads.MIME_TYPE, "application/pdf");
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri dlUri = getContext().getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (dlUri != null) {
                        try (InputStream in = getContext().getAssets().open(ASSET_PATH);
                             OutputStream out = getContext().getContentResolver().openOutputStream(dlUri)) {
                            if (out != null) {
                                byte[] buf = new byte[8192];
                                int len;
                                while ((len = in.read(buf)) > 0) {
                                    out.write(buf, 0, len);
                                }
                                savedToDownloads = true;
                            }
                        }
                    }
                }
            } catch (Exception ignored) {
                // Non-fatal if MediaStore insert fails; FileProvider open still works
            }

            // 3. Open directly in device's native PDF viewer
            Uri contentUri = FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                cacheFile
            );
            Intent viewIntent = new Intent(Intent.ACTION_VIEW);
            viewIntent.setDataAndType(contentUri, "application/pdf");
            viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);

            boolean opened = false;
            try {
                getActivity().startActivity(Intent.createChooser(viewIntent, "Open Timetable PDF"));
                opened = true;
            } catch (Exception ignored) {
                opened = false;
            }

            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("opened", opened);
            ret.put("savedToDownloads", savedToDownloads);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to open bundled PDF: " + e.getMessage(), e);
        }
    }
}
