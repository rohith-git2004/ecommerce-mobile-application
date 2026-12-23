package com.eurocloud.erp;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.Locale;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private TextToSpeech tts;
    private boolean ttsReady = false;
    private SpeechRecognizer speechRecognizer;
    private ActivityResultLauncher<String> micPermissionLauncher;
    private boolean startNativeOnGrant = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        micPermissionLauncher = registerForActivityResult(
            new ActivityResultContracts.RequestPermission(),
            granted -> {
                if (granted) {
                    evalJs("window.__ecAndroidMicPermission && window.__ecAndroidMicPermission('granted')");
                    if (startNativeOnGrant) {
                        startNativeOnGrant = false;
                        runOnUiThread(this::beginNativeSpeech);
                    }
                } else {
                    startNativeOnGrant = false;
                    boolean permanentlyDenied = !ActivityCompat.shouldShowRequestPermissionRationale(MainActivity.this, Manifest.permission.RECORD_AUDIO);
                    evalJs("window.__ecAndroidMicPermission && window.__ecAndroidMicPermission(" + JSONObject.quote(permanentlyDenied ? "denied-forever" : "denied") + ")");
                }
            }
        );

        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                int res = tts.setLanguage(Locale.US);
                ttsReady = res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED;
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String utteranceId) {}

                    @Override
                    public void onDone(String utteranceId) {
                        runOnUiThread(() -> evalJs("window.__ecAndroidTtsDone && window.__ecAndroidTtsDone()"));
                    }

                    @Override
                    public void onError(String utteranceId) {
                        runOnUiThread(() -> evalJs("window.__ecAndroidTtsDone && window.__ecAndroidTtsDone()"));
                    }
                });
            }
        });

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new VoiceBridge(), "EuroCloudVoice");
        }
    }

    private void evalJs(String script) {
        if (getBridge() == null) return;
        WebView wv = getBridge().getWebView();
        if (wv != null) {
            wv.post(() -> wv.evaluateJavascript(script, null));
        }
    }

    private void beginNativeSpeech() {
        if (isFinishing()) return;
        if (speechRecognizer != null) {
            try { speechRecognizer.destroy(); } catch (Exception ignored) {}
            speechRecognizer = null;
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            evalJs("window.__ecAndroidSpeechError && window.__ecAndroidSpeechError('unavailable')");
            return;
        }
        speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this);
        speechRecognizer.setRecognitionListener(new RecognitionListener() {
            @Override public void onReadyForSpeech(Bundle params) {
                evalJs("window.__ecAndroidSpeechReady && window.__ecAndroidSpeechReady()");
            }
            @Override public void onBeginningOfSpeech() {}
            @Override public void onRmsChanged(float rmsdB) {}
            @Override public void onBufferReceived(byte[] buffer) {}
            @Override public void onEndOfSpeech() {}
            @Override public void onError(int error) {
                String code = error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "not-allowed"
                    : (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) ? "no-speech"
                    : "error";
                evalJs("window.__ecAndroidSpeechError && window.__ecAndroidSpeechError(" + JSONObject.quote(code) + ")");
            }
            @Override public void onResults(Bundle results) {
                ArrayList<String> list = results != null ? results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) : null;
                String text = (list != null && !list.isEmpty()) ? list.get(0) : "";
                evalJs("window.__ecAndroidSpeechResult && window.__ecAndroidSpeechResult(" + JSONObject.quote(text) + ", true)");
            }
            @Override public void onPartialResults(Bundle partialResults) {
                ArrayList<String> list = partialResults != null ? partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) : null;
                String text = (list != null && !list.isEmpty()) ? list.get(0) : "";
                if (!text.isEmpty()) {
                    evalJs("window.__ecAndroidSpeechResult && window.__ecAndroidSpeechResult(" + JSONObject.quote(text) + ", false)");
                }
            }
            @Override public void onEvent(int eventType, Bundle params) {}
        });

        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-US");
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        speechRecognizer.startListening(intent);
    }

    @Override
    public void onDestroy() {
        if (speechRecognizer != null) {
            try { speechRecognizer.destroy(); } catch (Exception ignored) {}
            speechRecognizer = null;
        }
        if (tts != null) {
            try {
                tts.stop();
                tts.shutdown();
            } catch (Exception ignored) {}
            tts = null;
        }
        super.onDestroy();
    }

    public class VoiceBridge {
        @JavascriptInterface
        public boolean isTtsAvailable() {
            return ttsReady;
        }

        @JavascriptInterface
        public void speak(String text) {
            if (!ttsReady || tts == null || text == null) {
                evalJs("window.__ecAndroidTtsDone && window.__ecAndroidTtsDone()");
                return;
            }
            runOnUiThread(() -> {
                Bundle params = new Bundle();
                int res = tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, "ec-ai-reply");
                if (res == TextToSpeech.ERROR) {
                    evalJs("window.__ecAndroidTtsDone && window.__ecAndroidTtsDone()");
                }
            });
        }

        @JavascriptInterface
        public void stopSpeak() {
            if (tts != null) {
                runOnUiThread(() -> tts.stop());
            }
        }

        @JavascriptInterface
        public boolean hasMicPermission() {
            return ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void requestMicPermission() {
            runOnUiThread(() -> {
                if (hasMicPermission()) {
                    evalJs("window.__ecAndroidMicPermission && window.__ecAndroidMicPermission('granted')");
                } else {
                    startNativeOnGrant = false;
                    micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO);
                }
            });
        }

        @JavascriptInterface
        public boolean isSpeechAvailable() {
            return SpeechRecognizer.isRecognitionAvailable(MainActivity.this);
        }

        @JavascriptInterface
        public void startNativeSpeech() {
            runOnUiThread(() -> {
                if (hasMicPermission()) {
                    beginNativeSpeech();
                } else {
                    startNativeOnGrant = true;
                    micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO);
                }
            });
        }

        @JavascriptInterface
        public void stopNativeSpeech() {
            runOnUiThread(() -> {
                if (speechRecognizer != null) {
                    try { speechRecognizer.stopListening(); } catch (Exception ignored) {}
                }
            });
        }

        @JavascriptInterface
        public void openAppSettings() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.fromParts("package", getPackageName(), null));
                startActivity(intent);
            });
        }
    }
}
