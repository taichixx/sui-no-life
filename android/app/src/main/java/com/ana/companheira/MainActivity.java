package com.ana.companheira;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(IALocalPlugin.class);   // IA dentro do celular (experimental)
        super.onCreate(savedInstanceState);
    }
}
