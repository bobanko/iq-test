// Accounts whose runs are the developer's own tests (max scores from knowing how
// the questions are built). They are treated as junk: left out of every ranking and chart.
// Add a uid here after testing from a new browser or device: all-results.html shows it on hover over the name.
export const TESTER_USER_IDS = new Set([
  "3WWLXVN7XsW24uMIZ07GiLx4nNu2", // admin (Google sign-in)
  "FK64Ik95TcTY61M92l9IR7xdPLi2", // "Iphone github chrome"
  "w4duJDMnTmN09uLkZzITmQ18XLZ2", // "Bob iphone 2026dec"
]);
