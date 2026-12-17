package br.com.taurinos.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            registerPlugin(AppUpdaterPlugin.class);
        } catch (Exception ignored) {}
    }
}
