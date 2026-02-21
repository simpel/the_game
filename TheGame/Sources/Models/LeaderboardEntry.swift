import Foundation

struct LeaderboardEntry: Codable, Identifiable {
    let id: UUID
    let userId: UUID
    let displayName: String
    let score: Int
    let createdAt: Date

    enum CodingKeys: String, CodingKey {
        case id
        case userId = "user_id"
        case displayName = "display_name"
        case score
        case createdAt = "created_at"
    }
}
