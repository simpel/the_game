package se.joelsanden.road;

import android.content.Intent;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.games.AuthenticationResult;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.tasks.Task;
import org.json.JSONException;

/** Play Games for the page (src/platform/native.ts). GamesPlugin.swift is the same for Game Center. */
@CapacitorPlugin(name = "Games")
public class GamesPlugin extends Plugin {

    private static final int OPEN = 9004;

    @PluginMethod
    public void signedIn(PluginCall call) {
        if (!RoadApp.hasGames(getContext())) {
            answer(call, false);
            return;
        }
        answer(call, PlayGames.getGamesSignInClient(getActivity()).isAuthenticated());
    }

    /** Signs in, asking the player if it takes that. */
    @PluginMethod
    public void signIn(PluginCall call) {
        if (!RoadApp.hasGames(getContext())) {
            answer(call, false);
            return;
        }
        PlayGames.getGamesSignInClient(getActivity()).isAuthenticated().addOnCompleteListener((task) -> {
            if (in(task)) answer(call, true);
            else answer(call, PlayGames.getGamesSignInClient(getActivity()).signIn());
        });
    }

    /** Only once signed in. Google keeps the best score, and an achievement is earned once however often it is sent. */
    @PluginMethod
    public void report(PluginCall call) {
        String board = call.getString("board");
        Integer score = call.getInt("score");
        JSArray feats = call.getArray("feats", new JSArray());
        if (board == null || score == null) {
            call.reject("board and score are needed");
            return;
        }
        try {
            if (score > 0) PlayGames.getLeaderboardsClient(getActivity()).submitScore(board, score);
            for (Object id : feats.toList()) PlayGames.getAchievementsClient(getActivity()).unlock((String) id);
            call.resolve();
        } catch (JSONException e) {
            call.reject(e.getMessage());
        }
    }

    /** Only once signed in. `board`: that leaderboard; without it, the achievements. */
    @PluginMethod
    public void open(PluginCall call) {
        String board = call.getString("board");
        Task<Intent> screen = board != null
            ? PlayGames.getLeaderboardsClient(getActivity()).getLeaderboardIntent(board)
            : PlayGames.getAchievementsClient(getActivity()).getAchievementsIntent();
        screen
            .addOnSuccessListener((intent) -> {
                getActivity().startActivityForResult(intent, OPEN); // Google wants to know who opened it
                call.resolve();
            })
            .addOnFailureListener((e) -> call.reject(e.getMessage()));
    }

    private static boolean in(Task<AuthenticationResult> task) {
        return task.isSuccessful() && task.getResult().isAuthenticated();
    }

    private void answer(PluginCall call, Task<AuthenticationResult> task) {
        task.addOnCompleteListener((t) -> answer(call, in(t)));
    }

    private void answer(PluginCall call, boolean signedIn) {
        call.resolve(new JSObject().put("signedIn", signedIn));
    }
}
