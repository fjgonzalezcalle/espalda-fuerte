package es.lector;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Locale;

/** Ventana única: muestra la aplicación web incluida en assets/ y le presta voz, archivos y botones. */
public class Principal extends Activity {
    // Dominio reservado por Google para contenido local: nunca sale a internet.
    private static final String SITIO = "appassets.androidplatform.net";
    private static final int ELEGIR = 1, GUARDAR = 2;
    private WebView web;
    private TextToSpeech voz;
    private boolean vozLista, volumen, cargada;
    private ValueCallback<Uri[]> espera;
    private volatile Uri entrante;
    private String porGuardar;

    @Override protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        web = new WebView(this);
        setContentView(web);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setTextZoom(100);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Puente(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest p) {
                return SITIO.equals(p.getUrl().getHost()) ? sirve(p.getUrl().getPath()) : null;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
                if (SITIO.equals(Uri.parse(url).getHost())) return false;
                fuera(url);
                return true;
            }
            @Override public void onPageFinished(WebView v, String url) { cargada = true; }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> r, FileChooserParams p) {
                if (espera != null) espera.onReceiveValue(null);
                espera = r;
                // Algunos gestores no reconocen los .epub y los anuncian como archivo genérico o ZIP.
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                    .putExtra(Intent.EXTRA_MIME_TYPES, new String[] {"application/epub+zip", "application/octet-stream", "application/zip"})
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try { startActivityForResult(i, ELEGIR); }
                catch (ActivityNotFoundException e) { espera = null; return false; }
                return true;
            }
        });
        voz = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
            @Override public void onInit(int r) {
                if (r != TextToSpeech.SUCCESS) return;
                int i = voz.setLanguage(Locale.UK);
                if (i < 0) i = voz.setLanguage(Locale.US);
                vozLista = i >= 0;
                voz.setSpeechRate(0.9f);
            }
        });
        if (estado == null) recibe(getIntent());
        web.loadUrl("https://" + SITIO + "/index.html");
    }

    /** Archivos de la aplicación y, en /_entrante, el libro abierto desde otra aplicación. */
    private WebResourceResponse sirve(String ruta) {
        try {
            if ("/_entrante".equals(ruta) && entrante != null) {
                Uri u = entrante;
                entrante = null;
                return new WebResourceResponse("application/epub+zip", null, getContentResolver().openInputStream(u));
            }
            InputStream f = getAssets().open("web" + ruta);
            return new WebResourceResponse(tipo(ruta), "utf-8", f);
        } catch (IOException | RuntimeException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "No encontrado", null, null);
        }
    }

    private static String tipo(String r) {
        if (r.endsWith(".html")) return "text/html";
        if (r.endsWith(".js")) return "text/javascript";
        if (r.endsWith(".css")) return "text/css";
        if (r.endsWith(".svg")) return "image/svg+xml";
        if (r.endsWith(".json")) return "application/json";
        if (r.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    private void fuera(String url) {
        if (!url.startsWith("https://") && !url.startsWith("http://")) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
        catch (ActivityNotFoundException e) { avisa("No hay ninguna aplicación para abrir el enlace."); }
    }

    private void avisa(String t) { Toast.makeText(this, t, Toast.LENGTH_LONG).show(); }

    @SuppressWarnings("deprecation")
    private void recibe(Intent i) {
        Uri u = null;
        if (Intent.ACTION_VIEW.equals(i.getAction())) u = i.getData();
        else if (Intent.ACTION_SEND.equals(i.getAction())) u = i.getParcelableExtra(Intent.EXTRA_STREAM);
        if (u != null && "content".equals(u.getScheme())) entrante = u;
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        recibe(i);
        if (cargada) web.evaluateJavascript("window.entrante&&entrante()", null);
    }

    @Override protected void onActivityResult(int que, int resultado, Intent d) {
        boolean bien = resultado == RESULT_OK && d != null;
        if (que == ELEGIR && espera != null) {
            Uri[] us = null;
            if (bien && d.getClipData() != null) {
                us = new Uri[d.getClipData().getItemCount()];
                for (int i = 0; i < us.length; i++) us[i] = d.getClipData().getItemAt(i).getUri();
            } else if (bien && d.getData() != null) us = new Uri[] {d.getData()};
            espera.onReceiveValue(us);
            espera = null;
        } else if (que == GUARDAR && bien && porGuardar != null) {
            try (OutputStream s = getContentResolver().openOutputStream(d.getData())) {
                s.write(porGuardar.getBytes("UTF-8"));
                avisa("Lista guardada.");
            } catch (IOException | RuntimeException e) { avisa("No se ha podido guardar la lista."); }
            porGuardar = null;
        }
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("window.atras?atras():false", new ValueCallback<String>() {
            @Override public void onReceiveValue(String r) { if (!"true".equals(r)) finish(); }
        });
    }

    @Override public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        if (volumen && (k == KeyEvent.KEYCODE_VOLUME_DOWN || k == KeyEvent.KEYCODE_VOLUME_UP)) {
            if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0)
                web.evaluateJavascript("volumen(" + (k == KeyEvent.KEYCODE_VOLUME_DOWN ? 1 : -1) + ")", null);
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    @Override protected void onDestroy() {
        voz.shutdown();
        web.destroy();
        super.onDestroy();
    }

    /** Funciones que la página puede pedir como «Android.…». */
    private class Puente {
        @JavascriptInterface public boolean hayLibro() { return entrante != null; }

        @JavascriptInterface public void decir(final String t) {
            runOnUiThread(new Runnable() { @Override public void run() {
                if (vozLista) voz.speak(t, TextToSpeech.QUEUE_FLUSH, null, "p");
                else avisa("El móvil no tiene instalada una voz en inglés (Ajustes › Texto a voz).");
            } });
        }

        @JavascriptInterface public void leyendo(final boolean si, final boolean conVolumen) {
            runOnUiThread(new Runnable() { @Override public void run() {
                volumen = si && conVolumen;
                if (si) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } });
        }

        @JavascriptInterface public void tema(final String color, final boolean claro) {
            runOnUiThread(new Runnable() { @Override public void run() {
                int c = Color.parseColor(color);
                getWindow().setStatusBarColor(c);
                getWindow().setNavigationBarColor(c);
                web.setBackgroundColor(c);
                // 0x10: SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR (API 26)
                getWindow().getDecorView().setSystemUiVisibility(claro ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | 0x10 : 0);
            } });
        }

        @JavascriptInterface public void guardar(final String nombre, final String texto) {
            runOnUiThread(new Runnable() { @Override public void run() {
                porGuardar = texto;
                try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("text/csv").putExtra(Intent.EXTRA_TITLE, nombre), GUARDAR); }
                catch (ActivityNotFoundException e) { avisa("No se puede guardar en este móvil."); }
            } });
        }
    }
}
