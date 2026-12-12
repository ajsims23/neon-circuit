/**
 * Global leaderboard backend (Supabase). Both values are public by design: the publishable
 * key only allows what the table's row-level security policies permit (read + insert scores).
 * Leave them empty to run the game with the online leaderboard switched off.
 */
export const LEADERBOARD = {
  url: '',
  key: '',
};
