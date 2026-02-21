import Foundation

struct PlayerProfile: Codable, Identifiable {
    let id: UUID
    let userId: UUID
    var displayName: String
    var avatarUrl: String?
    var highScore: Int
    var gamesPlayed: Int
    let createdAt: Date

    enum CodingKeys: String, CodingKey {
        case id
        case userId = "user_id"
        case displayName = "display_name"
        case avatarUrl = "avatar_url"
        case highScore = "high_score"
        case gamesPlayed = "games_played"
        case createdAt = "created_at"
    }
}
