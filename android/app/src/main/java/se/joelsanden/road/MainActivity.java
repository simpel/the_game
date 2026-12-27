package se.joelsanden.road;

import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.media.AudioManager;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.annotation.NonNull;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(GamesPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // the volume keys change the game's sound, also while it is silent
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        setOrientation(getResources().getConfiguration());
    }

    @Override
    public void onConfigurationChanged(@NonNull Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        setOrientation(newConfig); // a foldable opened or closed
    }

    /** Phones stay upright; tablets turn as they like. */
    private void setOrientation(Configuration config) {
        boolean tablet = config.smallestScreenWidthDp >= 600;
        setRequestedOrientation(tablet ? ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
    }
}
