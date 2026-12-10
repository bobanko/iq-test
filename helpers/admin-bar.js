import {
  onAdminStateChanged,
  signInAdmin,
  signOutAdmin,
} from "../endpoints/admin.js";

// Sign in / out corner for admin pages (styles/admin-bar.css).
// onChange({ user, isAdmin }) runs on load and after every sign in / out.
export function initAdminBar(onChange) {
  const $bar = document.createElement("div");
  $bar.className = "admin-bar";
  document.body.appendChild($bar);

  onAdminStateChanged((state) => {
    renderAdminBar($bar, state);
    onChange(state);
  });
}

function renderAdminBar($bar, { user, isAdmin }) {
  const isSignedIn = user && !user.isAnonymous;
  const $items = [];

  if (isSignedIn) {
    const $who = document.createElement("span");
    $who.className = "admin-bar-who";
    $who.textContent = isAdmin ? `🔓 ${user.email}` : `${user.email}: not an admin`;
    $items.push($who);

    if (!isAdmin) {
      // to add this account: Firestore > admins > document id = this uid
      const $uid = document.createElement("code");
      $uid.className = "admin-bar-uid";
      $uid.textContent = user.uid;
      $uid.title = "add a document with this id to the admins collection";
      $items.push($uid);
    }

    $items.push(createButton("sign out", () => signOutAdmin()));
  } else {
    $items.push(
      createButton("🔒 admin sign in", () =>
        signInAdmin().catch((error) => {
          if (error.code !== "auth/popup-closed-by-user") alert(error.message);
        }),
      ),
    );
  }

  $bar.replaceChildren(...$items);
}

function createButton(text, onClick) {
  const $button = document.createElement("button");
  $button.className = "btn-secondary px-10";
  $button.textContent = text;
  $button.addEventListener("click", onClick);
  return $button;
}
