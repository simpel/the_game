package se.joelsanden.road;

import android.app.Application;
import android.content.Context;
import com.google.android.gms.games.PlayGamesSdk;

public class RoadApp extends Application {

    @Override
    public void onCreate() {
        super.onCreate();
        // signs in players who already use Play Games, without a question
        if (hasGames(this)) PlayGamesSdk.initialize(this);
    }

    /** Play Games is set up (res/values/games.xml). Its SDK must not be touched otherwise. */
    static boolean hasGames(Context context) {
        return !context.getString(R.string.game_services_project_id).trim().isEmpty();
    }
}
