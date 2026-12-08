package com.chetan.appbuilder;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebSettings;
import android.net.Uri;

public class MainActivity extends Activity {

    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);

        webView.setWebViewClient(new WebViewClient());

        String appUrl = getIntent().getStringExtra("APP_URL");

        if (appUrl != null &&
            (appUrl.startsWith("https://") ||
             appUrl.startsWith("http://"))) {

            webView.loadUrl(appUrl);

        } else {
            webView.loadData(
                "<h2>Chetan App Builder</h2><p>App URL is not configured yet.</p>",
                "text/html",
                "UTF-8"
            );
        }
    }

    @Override
    public void onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
