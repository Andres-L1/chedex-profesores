package app.chedex.profesores;

import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.print.PdfWriter;
import android.print.PrintAttributes;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.IOException;

// HTML → PDF A4 con un WebView fuera de pantalla (base https://localhost/, mismos recursos que la app)
// y PrintDocumentAdapter; después abre la hoja «Compartir».
@CapacitorPlugin(name = "PdfPrint")
public class PdfPrintPlugin extends Plugin {

    private static final long TIMEOUT_MS = 20000;

    @PluginMethod
    public void htmlToPdf(PluginCall call) {
        String html = call.getString("html");
        String name = call.getString("fileName", "");
        if (html == null || html.isEmpty()) {
            call.reject("Falta el contenido del PDF.");
            return;
        }
        // Solo el nombre: nada de rutas ni caracteres no válidos.
        name = name.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", "_").trim();
        if (name.isEmpty() || name.startsWith(".")) name = "documento" + name;
        if (!name.toLowerCase().endsWith(".pdf")) name += ".pdf";
        String fileName = name;

        getActivity().runOnUiThread(() -> render(call, html, fileName));
    }

    private void render(PluginCall call, String html, String fileName) {
        WebView web = new WebView(getContext());
        web.getSettings().setJavaScriptEnabled(false);
        Handler handler = new Handler(Looper.getMainLooper());
        boolean[] finished = { false, false }; // [página cargada, llamada resuelta]

        Runnable timeout = () -> {
            if (finished[1]) return;
            finished[1] = true;
            web.destroy();
            call.reject("El PDF tardó demasiado en generarse.");
        };
        handler.postDelayed(timeout, TIMEOUT_MS);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return getBridge().getLocalServer().shouldInterceptRequest(request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (finished[0] || finished[1]) return;
                finished[0] = true;
                write(call, web, fileName, handler, timeout, finished);
            }
        });
        web.loadDataWithBaseURL("https://localhost/", html, "text/html", "utf-8", null);
    }

    private void write(PluginCall call, WebView web, String fileName, Handler handler, Runnable timeout, boolean[] finished) {
        File dir = new File(getContext().getCacheDir(), "pdf");
        dir.mkdirs();
        File file = new File(dir, fileName);
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) if (!f.equals(file)) f.delete();

        ParcelFileDescriptor out;
        try {
            out = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_CREATE | ParcelFileDescriptor.MODE_TRUNCATE | ParcelFileDescriptor.MODE_READ_WRITE);
        } catch (IOException e) {
            finish(call, web, handler, timeout, finished, "No se pudo crear el archivo PDF.", null);
            return;
        }
        PrintAttributes attrs = new PrintAttributes.Builder()
            .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
            .setResolution(new PrintAttributes.Resolution("pdf", "pdf", 600, 600))
            .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
            .build();
        PdfWriter.write(web.createPrintDocumentAdapter(fileName), attrs, out, new PdfWriter.Done() {
            @Override
            public void ok() {
                close(out);
                finish(call, web, handler, timeout, finished, null, file);
            }

            @Override
            public void fail(String error) {
                close(out);
                file.delete();
                finish(call, web, handler, timeout, finished, error, null);
            }
        });
    }

    private void finish(PluginCall call, WebView web, Handler handler, Runnable timeout, boolean[] finished, String error, File file) {
        if (finished[1]) return;
        finished[1] = true;
        handler.removeCallbacks(timeout);
        web.destroy();
        if (error != null) {
            call.reject(error);
            return;
        }
        try {
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND)
                .setType("application/pdf")
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(send, file.getName()));
            call.resolve();
        } catch (Exception e) {
            call.reject("No se pudo abrir «Compartir».");
        }
    }

    private static void close(ParcelFileDescriptor out) {
        try {
            out.close();
        } catch (IOException ignored) {}
    }
}
