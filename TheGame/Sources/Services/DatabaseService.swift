import Foundation
import Supabase

final class DatabaseService {
    private var client: SupabaseClient { SupabaseConfig.client }

    // MARK: - Player Profile

    func fetchPlayerProfile(userId: UUID) async throws -> PlayerProfile? {
        let response: [PlayerProfile] = try await client
            .from("player_profiles")
            .select()
            .eq("user_id", value: userId.uuidString)
            .execute()
            .value
        return response.first
    }

    func upsertPlayerProfile(_ profile: PlayerProfile) async throws {
        try await client
            .from("player_profiles")
            .upsert(profile)
            .execute()
    }

    // MARK: - Leaderboard

    func fetchLeaderboard(limit: Int = 25) async throws -> [LeaderboardEntry] {
        let response: [LeaderboardEntry] = try await client
            .from("leaderboard")
            .select()
            .order("score", ascending: false)
            .limit(limit)
            .execute()
            .value
        return response
    }

    func submitScore(_ entry: LeaderboardEntry) async throws {
        try await client
            .from("leaderboard")
            .insert(entry)
            .execute()
    }

    // MARK: - Game Sessions

    func saveGameSession(_ session: GameSession) async throws {
        try await client
            .from("game_sessions")
            .insert(session)
            .execute()
    }

    func fetchGameSessions(userId: UUID, limit: Int = 10) async throws -> [GameSession] {
        let response: [GameSession] = try await client
            .from("game_sessions")
            .select()
            .eq("user_id", value: userId.uuidString)
            .order("created_at", ascending: false)
            .limit(limit)
            .execute()
            .value
        return response
    }
}
