import Foundation
import Supabase

enum SupabaseConfig {
    // TODO: Replace with your actual Supabase project credentials.
    // You can also load these from environment or a Secrets.swift file (gitignored).
    static let projectURL = URL(string: "https://YOUR_PROJECT_ID.supabase.co")!
    static let anonKey = "YOUR_ANON_KEY"

    static let client = SupabaseClient(
        supabaseURL: projectURL,
        supabaseKey: anonKey
    )
}
