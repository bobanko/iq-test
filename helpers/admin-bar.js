import {
  onAdminStateChanged,
  signInAdmin,
  signOutAdmin,
} from "../endpoints/admin.js";

// Admin part of the footers (styles/admin-bar.css, styles/theme.css):
// - $adminLinks: links to the admin pages, inside the footer menu, shown only while an admin is signed in (any page);
// - $adminAccount: sign in / out (admin pages only).

const ADMIN_PAGES = [
  { href: "./all-results.html", text: "📊 all results" },
  { href: "./feedback.html", text: "💬 feedback" },
];

// landing, result: just the links
export function initAdminLinks($links = document.getElementById("$adminLinks")) {
  if (!$links) return;

  renderAdminLinks($links);
  onAdminStateChanged(({ isAdmin }) => {
    $links.hidden = !isAdmin;
  });
}

// admin pages: links + sign in / out.
// onChange({ user, isAdmin }) runs on load and after every sign in / out.
export function initAdminBar(onChange) {
  const $links = document.getElementById("$adminLinks");
  const $account = document.getElementById("$adminAccount");

  renderAdminLinks($links);
  onAdminStateChanged((state) => {
    $links.hidden = !state.isAdmin;
    renderAdminAccount($account, state);
    onChange(state);
  });
}

function renderAdminLinks($links) {
  const page = (url) => url.pathname.replace(/\.html$/, "");

  $links.replaceChildren(
    ...ADMIN_PAGES.map(({ href, text }) => {
      const $link = document.createElement("a");
      $link.className = "p-10"; // like the other footer menu items
      $link.href = href;
      $link.textContent = text;
      if (page(new URL($link.href)) === page(location)) {
        $link.setAttribute("aria-current", "page");
      }
      return $link;
    }),
  );
}

function renderAdminAccount($account, { user, isAdmin }) {
  const isSignedIn = user && !user.isAnonymous;
  const $items = [];

  if (isSignedIn) {
    const $who = document.createElement("span");
    $who.className = "admin-account-who";
    $who.textContent = isAdmin
      ? `🔓 ${user.email}`
      : `${user.email}: not an admin`;
    $items.push($who);

    if (!isAdmin) {
      // to add this account: Firestore > admins > document id = this uid
      const $uid = document.createElement("code");
      $uid.className = "admin-account-uid";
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

  $account.replaceChildren(...$items);
}

function createButton(text, onClick) {
  const $button = document.createElement("button");
  $button.className = "btn-secondary px-10";
  $button.textContent = text;
  $button.addEventListener("click", onClick);
  return $button;
}
