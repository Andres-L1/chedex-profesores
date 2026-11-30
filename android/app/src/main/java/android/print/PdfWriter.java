package android.print;

import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;

// Vive en android.print porque los constructores de LayoutResultCallback y WriteResultCallback
// están ocultos (@hide) en el SDK; en tiempo de ejecución son públicos.
public final class PdfWriter {

    public interface Done {
        void ok();
        void fail(String error);
    }

    private PdfWriter() {}

    public static void write(PrintDocumentAdapter adapter, PrintAttributes attrs, ParcelFileDescriptor out, Done done) {
        adapter.onStart();
        adapter.onLayout(null, attrs, new CancellationSignal(), new PrintDocumentAdapter.LayoutResultCallback() {
            @Override
            public void onLayoutFinished(PrintDocumentInfo info, boolean changed) {
                adapter.onWrite(new PageRange[] { PageRange.ALL_PAGES }, out, new CancellationSignal(), new PrintDocumentAdapter.WriteResultCallback() {
                    @Override
                    public void onWriteFinished(PageRange[] pages) {
                        adapter.onFinish();
                        done.ok();
                    }

                    @Override
                    public void onWriteFailed(CharSequence error) {
                        adapter.onFinish();
                        done.fail("No se pudo escribir el PDF.");
                    }

                    @Override
                    public void onWriteCancelled() {
                        adapter.onFinish();
                        done.fail("Se canceló la creación del PDF.");
                    }
                });
            }

            @Override
            public void onLayoutFailed(CharSequence error) {
                adapter.onFinish();
                done.fail("No se pudo maquetar el PDF.");
            }
        }, new Bundle());
    }
}
