package app.photovault.phone;

import android.app.Activity;
import android.content.Intent;
import android.content.IntentSender;
import android.os.Bundle;

/** Invisible; it only carries Android's own "Allow Photo Vault to delete these?" dialog. */
public final class DeleteActivity extends Activity {
    private DeleteGate gate;
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved); gate = DeleteGate.current; if (saved != null) return; // the dialog is already up
        if (gate == null || !gate.claim()) { gate = null; finish(); return; }
        try { startIntentSenderForResult(gate.question.getIntentSender(), 7, null, 0, 0, 0); } catch (IntentSender.SendIntentException e) { gate.answer(); finish(); }
    }
    @Override protected void onActivityResult(int request, int result, Intent data) { if (gate != null) gate.answer(); finish(); }
}
