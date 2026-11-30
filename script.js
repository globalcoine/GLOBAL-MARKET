
(() => {
  "use strict";

  const supabase = window.supabaseClient;
  const app = document.getElementById("global-market-app");

  if (!supabase || !app) {
    console.error("GLOBAL MARKET: Supabase or app container not found.");
    return;
  }

  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  let currentUser = null;
  let currentProfile = null;
  let currentSeller = null;
  let recoveryMode =
    window.location.hash.includes("type=recovery") ||
    new URLSearchParams(window.location.search).get("type") === "recovery";

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function showMessage(message, isError = false) {
    let box = document.getElementById("gm-message");

    if (!box) {
      box = document.createElement("div");
      box.id = "gm-message";
      app.prepend(box);
    }

    box.textContent = message;
    box.style.color = isError ? "#b00020" : "#18753c";
  }

  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      showMessage(error.message, true);
      return;
    }

    currentUser = null;
    currentProfile = null;
    currentSeller = null;
    await loadDashboard();
  }

  async function getCurrentUser() {
    const { data, error } = await supabase.auth.getUser();

    if (error) {
      console.error(error.message);
      return null;
    }

    return data.user;
  }

  // PASSWORD RECOVERY

  function showPasswordRecovery() {
    recoveryMode = true;

    app.innerHTML = `
      <section class="gm-auth">
        <h2>GLOBAL MARKET</h2>
        <h3>Reset Your Password</h3>

        <p>Enter your new password below.</p>

        <label>New Password</label>
        <input
          id="gm-new-password"
          type="password"
          minlength="8"
          autocomplete="new-password"
          placeholder="New password"
        >

        <label>Confirm New Password</label>
        <input
          id="gm-confirm-password"
          type="password"
          minlength="8"
          autocomplete="new-password"
          placeholder="Confirm password"
        >

        <button id="gm-save-password" type="button">
          Save New Password
        </button>
      </section>
    `;

    document.getElementById("gm-save-password")
      .addEventListener("click", saveNewPassword);
  }

  async function saveNewPassword() {
    const password =
      document.getElementById("gm-new-password").value;

    const confirmation =
      document.getElementById("gm-confirm-password").value;

    if (password.length < 8) {
      showMessage("Password must contain at least 8 characters.", true);
      return;
    }

    if (password !== confirmation) {
      showMessage("Passwords do not match.", true);
      return;
    }

    showMessage("Saving your new password...");

    const { error } = await supabase.auth.updateUser({
      password: password
    });

    if (error) {
      showMessage(error.message, true);
      return;
    }

    recoveryMode = false;

    showMessage("Password updated successfully. You can now sign in.");

    await supabase.auth.signOut();
    currentUser = null;

    showAuthScreen();
    showMessage("Your password has been changed. Please sign in.");
  }

  // AUTHENTICATION

  function showAuthScreen() {
    app.innerHTML = `
      <section class="gm-auth">
        <h2>GLOBAL MARKET</h2>
        <h3>Welcome</h3>

        <label>Email</label>
        <input
          id="gm-email"
          type="email"
          autocomplete="email"
          placeholder="Your email"
        >

        <label>Password</label>
        <input
          id="gm-password"
          type="password"
          autocomplete="current-password"
          placeholder="Password"
        >

        <button id="gm-login" type="button">Sign In</button>
        <button id="gm-register" type="button">Create Account</button>
        <button id="gm-forgot-password" type="button">
          Forgot Password?
        </button>
      </section>
    `;

    document.getElementById("gm-login")
      .addEventListener("click", login);

    document.getElementById("gm-register")
      .addEventListener("click", register);

    document.getElementById("gm-forgot-password")
      .addEventListener("click", sendPasswordRecovery);
  }

  async function login() {
    const email =
      document.getElementById("gm-email").value.trim();

    const password =
      document.getElementById("gm-password").value;

    if (!email || !password) {
      showMessage("Enter your email and password.", true);
      return;
    }

    showMessage("Signing in...");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      showMessage(error.message, true);
      return;
    }

    recoveryMode = false;
    await loadDashboard();
  }

  async function register() {
    const email =
      document.getElementById("gm-email").value.trim();

    const password =
      document.getElementById("gm-password").value;

    if (!email || password.length < 8) {
      showMessage(
        "Enter a valid email and a password of at least 8 characters.",
        true
      );
      return;
    }

    showMessage("Creating account...");

    const { error } = await supabase.auth.signUp({
      email,
      password
    });

    if (error) {
      showMessage(error.message, true);
      return;
    }

    showMessage(
      "Registration successful. Check your email to confirm your account."
    );
  }

  async function sendPasswordRecovery() {
    const email =
      document.getElementById("gm-email").value.trim();

    if (!email) {
      showMessage("Enter your email address first.", true);
      return;
    }

    showMessage("Sending password recovery email...");

    const { error } = await supabase.auth.resetPasswordForEmail(
      email,
      {
        redirectTo: window.location.origin
      }
    );

    if (error) {
      showMessage(error.message, true);
      return;
    }

    showMessage("Password recovery email sent. Check your inbox.");
  }

  // BUYER DASHBOARD

  function showBuyerScreen() {
    app.innerHTML = `
      <section>
        <h2>Welcome to Global Market</h2>
        <p>Your account is ready.</p>

        <button id="gm-become-seller" type="button">
          Become a Seller
        </button>

        <button id="gm-logout" type="button">Sign Out</button>
      </section>
    `;

    document.getElementById("gm-become-seller")
      .addEventListener("click", showSellerRegistration);

    document.getElementById("gm-logout")
      .addEventListener("click", logout);
  }

  // SELLER REGISTRATION

  function showSellerRegistration() {
    app.innerHTML = `
      <section>
        <h2>Seller Registration</h2>

        <label>Store Name</label>
        <input id="gm-store-name" type="text">

        <label>Owner Name</label>
        <input id="gm-owner-name" type="text">

        <label>Country</label>
        <input id="gm-country" type="text">

        <label>Phone</label>
        <input id="gm-phone" type="tel">

        <label>Store Description</label>
        <textarea id="gm-store-description"></textarea>

        <button id="gm-submit-seller" type="button">
          Submit Application
        </button>

        <button id="gm-back" type="button">Back</button>
      </section>
    `;

    document.getElementById("gm-back")
      .addEventListener("click", showBuyerScreen);

    document.getElementById("gm-submit-seller")
      .addEventListener("click", submitSellerApplication);
  }

  async function submitSellerApplication() {
    const storeName =
      document.getElementById("gm-store-name").value.trim();

    const ownerName =
      document.getElementById("gm-owner-name").value.trim();

    const country =
      document.getElementById("gm-country").value.trim();

    const phone =
      document.getElementById("gm-phone").value.trim();

    const description =
      document.getElementById("gm-store-description").value.trim();

    if (!storeName || !country) {
      showMessage("Store name and country are required.", true);
      return;
    }

    showMessage("Submitting seller application...");

    const { error } = await supabase
      .from("sellers")
      .insert({
        user_id: currentUser.id,
        store_name: storeName,
        owner_name: ownerName,
        email: currentUser.email,
        country,
        phone,
        description,
        subscription_status: "pending",
        is_approved: false
      });

    if (error) {
      showMessage(error.message, true);
      return;
    }

    showMessage("Application submitted. Please wait for admin approval.");
    await loadDashboard();
  }

  // SELLER DASHBOARD

  async function showSellerDashboard(seller) {
    const subscriptionActive =
      seller.is_approved === true &&
      seller.subscription_status === "active";

    app.innerHTML = `
      <section>
        <h2>Seller Dashboard</h2>
        <h3>${escapeHTML(seller.store_name)}</h3>

        <p>Store status:
          ${seller.is_approved ? "Approved" : "Pending approval"}
        </p>

        <p>Subscription:
          ${escapeHTML(seller.subscription_status || "Pending")}
        </p>

        <p>Monthly subscription: €${Number(
          seller.subscription_price_eur || 10
        ).toFixed(2)}</p>

        ${
          !seller.is_approved
            ? "<p>Your store is waiting for admin approval.</p>"
            : !subscriptionActive
              ? "<p>Your subscription is not active. Please contact the administrator.</p>"
              : `
                <hr>
                <h3>Add New Product</h3>

                <label>Product Name</label>
                <input id="gm-product-name" type="text">

                <label>Price (EUR)</label>
                <input id="gm-product-price" type="number" min="0.01" step="0.01">

                <label>Category</label>
                <input id="gm-product-category" type="text">

                <label>Image URL</label>
                <input id="gm-product-image" type="url">

                <label>Description</label>
                <textarea id="gm-product-description"></textarea>

                <label>Stock Quantity</label>
                <input id="gm-product-stock" type="number" min="0" value="1">

                <button id="gm-add-product" type="button">
                  Submit Product
                </button>
              `
        }

        <hr>
        <h3>My Products</h3>
        <div id="gm-my-products"></div>

        <button id="gm-logout" type="button">Sign Out</button>
      </section>
    `;

    document.getElementById("gm-logout")
      .addEventListener("click", logout);

    if (subscriptionActive) {
      document.getElementById("gm-add-product")
        .addEventListener("click", async () => {
          const name =
            document.getElementById("gm-product-name").value.trim();

          const price =
            Number(document.getElementById("gm-product-price").value);

          const category =
            document.getElementById("gm-product-category").value.trim();

          const image =
            document.getElementById("gm-product-image").value.trim();

          const description =
            document.getElementById("gm-product-description").value.trim();

          const stock =
            Number(document.getElementById("gm-product-stock").value);

          if (!name || !Number.isFinite(price) || price <= 0) {
            showMessage("Enter a product name and valid price.", true);
            return;
          }

          if (!Number.isInteger(stock) || stock < 0) {
            showMessage("Enter a valid stock quantity.", true);
            return;
          }

          showMessage("Submitting product...");

          const { error } = await supabase
            .from("products")
            .insert({
              seller_id: seller.id,
              name,
              name_en: name,
              price,
              price_eur: price,
              category,
              image_url: image,
              description,
              description_en: description,
              stock,
              is_active: true,
              approval_status: "pending"
            });

          if (error) {
            showMessage(error.message, true);
            return;
          }

          showMessage("Product submitted for approval.");
          await loadMyProducts(seller);
        });
    }

    await loadMyProducts(seller);
  }

  async function loadMyProducts(seller) {
    const container = document.getElementById("gm-my-products");
    if (!container) return;

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .eq("seller_id", seller.id)
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent =
        "Unable to load products: " + error.message;
      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML = "<p>No products yet.</p>";
      return;
    }

    container.innerHTML = data.map(product => `
      <div class="gm-product-item">
        <h4>${escapeHTML(product.name)}</h4>
        <p>Price: €${Number(
          product.price_eur ?? product.price
        ).toFixed(2)}</p>
        <p>Status: ${escapeHTML(product.approval_status || "Pending")}</p>
        <p>Stock: ${Number(product.stock || 0)}</p>
      </div>
    `).join("");
  }

  // ADMIN DASHBOARD

  async function showAdminDashboard() {
    app.innerHTML = `
      <section>
        <h2>Global Market Admin Dashboard</h2>

        <h3>Seller Management</h3>
        <div id="gm-admin-sellers">Loading sellers...</div>

        <hr>

        <h3>Product Management</h3>
        <div id="gm-admin-products">Loading products...</div>

        <button id="gm-admin-logout" type="button">Sign Out</button>
      </section>
    `;

    document.getElementById("gm-admin-logout")
      .addEventListener("click", logout);

    await loadAdminSellers();
    await loadAdminProducts();
  }

  async function loadAdminSellers() {
    const container = document.getElementById("gm-admin-sellers");
    if (!container) return;

    const { data, error } = await supabase
      .from("sellers")
      .select("id, store_name, email, country, description, is_approved, subscription_status, subscription_price_eur, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent =
        "Unable to load sellers: " + error.message;
      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML = "<p>No seller applications found.</p>";
      return;
    }

    container.innerHTML = data.map(seller => `
      <div class="gm-product-item">
        <h4>${escapeHTML(seller.store_name)}</h4>
        <p>Email: ${escapeHTML(seller.email)}</p>
        <p>Country: ${escapeHTML(seller.country)}</p>
        <p>Description: ${escapeHTML(seller.description)}</p>
        <p>Approval: ${seller.is_approved ? "Approved" : "Not approved"}</p>
        <p>Subscription: ${escapeHTML(seller.subscription_status || "Pending")}</p>
        <p>Monthly fee: €${Number(
          seller.subscription_price_eur || 10
        ).toFixed(2)}</p>

        <button type="button"
          data-seller-action="approve"
          data-seller-id="${escapeHTML(seller.id)}">
          Approve Store
        </button>

        <button type="button"
          data-seller-action="reject"
          data-seller-id="${escapeHTML(seller.id)}">
          Reject Store
        </button>

        <button type="button"
          data-seller-action="activate"
          data-seller-id="${escapeHTML(seller.id)}"
          ${!seller.is_approved ? "disabled" : ""}>
          Activate Subscription
        </button>

        <button type="button"
          data-seller-action="suspend"
          data-seller-id="${escapeHTML(seller.id)}">
          Suspend Subscription
        </button>
      </div>
    `).join("");

    container.querySelectorAll("[data-seller-action]")
      .forEach(button => {
        button.addEventListener("click", async () => {
          const sellerId =
            button.getAttribute("data-seller-id");

          const action =
            button.getAttribute("data-seller-action");

          const seller = data.find(item => item.id === sellerId);
          if (!seller) return;

          if (action === "activate" && !seller.is_approved) {
            showMessage(
              "Approve the store before activating its subscription.",
              true
            );
            return;
          }

          const confirmation = {
            approve: "Approve this seller store?",
            reject: "Reject this seller store?",
            activate: "Activate this seller subscription?",
            suspend: "Suspend this seller subscription?"
          };

          if (!confirm(confirmation[action])) return;

          const updates = {};

          if (action === "approve") {
            updates.is_approved = true;
          } else if (action === "reject") {
            updates.is_approved = false;
            updates.subscription_status = "pending";
          } else if (action === "activate") {
            updates.subscription_status = "active";
          } else if (action === "suspend") {
            updates.subscription_status = "suspended";
          }

          showMessage("Updating seller...");

          const { error } = await supabase
            .from("sellers")
            .update(updates)
            .eq("id", sellerId);

          if (error) {
            showMessage(error.message, true);
            return;
          }

          showMessage(
            action === "activate"
              ? "Subscription activated."
              : action === "suspend"
                ? "Subscription suspended."
                : action === "reject"
                  ? "Seller store rejected."
                  : "Seller store approved."
          );

          await loadAdminSellers();
        });
      });
  }

  // ADMIN PRODUCT MANAGEMENT

  async function loadAdminProducts() {
    const container = document.getElementById("gm-admin-products");
    if (!container) return;

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent =
        "Unable to load products: " + error.message;
      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML = "<p>No products found.</p>";
      return;
    }

    container.innerHTML = data.map(product => `
      <div class="gm-product-item">
        <h4>${escapeHTML(product.name)}</h4>
        <p>Price: €${Number(
          product.price_eur ?? product.price
        ).toFixed(2)}</p>
        <p>Category: ${escapeHTML(product.category)}</p>
        <p>Status: ${escapeHTML(product.approval_status || "Pending")}</p>
        <p>Stock: ${Number(product.stock || 0)}</p>

        <button type="button"
          data-product-action="approve"
          data-product-id="${escapeHTML(product.id)}">
          Approve Product
        </button>

        <button type="button"
          data-product-action="reject"
          data-product-id="${escapeHTML(product.id)}">
          Reject Product
        </button>
      </div>
    `).join("");

    container.querySelectorAll("[data-product-action]")
      .forEach(button => {
        button.addEventListener("click", async () => {
          const productId =
            button.getAttribute("data-product-id");

          const action =
            button.getAttribute("data-product-action");

          if (!confirm(
            action === "approve"
              ? "Approve this product?"
              : "Reject this product?"
          )) return;

          const { error } = await supabase
            .from("products")
            .update({
              approval_status:
                action === "approve" ? "approved" : "rejected"
            })
            .eq("id", productId);

          if (error) {
            showMessage(error.message, true);
            return;
          }

          showMessage(
            action === "approve"
              ? "Product approved."
              : "Product rejected."
          );

          await loadAdminProducts();
        });
      });
  }

  // PUBLIC MARKETPLACE

  async function loadPublicProducts() {
    const container =
      document.getElementById("gm-public-products");

    if (!container) return;

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .eq("is_active", true)
      .eq("approval_status", "approved")
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = "Unable to load products.";
      console.error(error.message);
      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML = "<p>No products available yet.</p>";
      return;
    }

    container.innerHTML = data.map(product => `
      <article class="gm-product-item">
        ${
          product.image_url
            ? `<img
                src="${escapeHTML(product.image_url)}"
                alt="${escapeHTML(product.name)}"
                loading="lazy"
                style="max-width:100%;height:auto;">
              `
            : ""
        }

        <h3>${escapeHTML(product.name_en || product.name)}</h3>
        <p>${escapeHTML(
          product.description_en || product.description
        )}</p>
        <p><strong>€${Number(
          product.price_eur ?? product.price
        ).toFixed(2)}</strong></p>
        <p>${escapeHTML(product.category)}</p>
      </article>
    `).join("");
  }

  // LOAD USER DASHBOARD

  async function loadDashboard() {
    if (recoveryMode) {
      showPasswordRecovery();
      return;
    }

    currentUser = await getCurrentUser();

    if (!currentUser) {
      showAuthScreen();
      return;
    }

    const { data: profile, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (error) {
      showMessage(error.message, true);
      return;
    }

    currentProfile = profile;

    if (profile?.role === "admin") {
      await showAdminDashboard();
      return;
    }

    const { data: seller, error: sellerError } = await supabase
      .from("sellers")
      .select("*")
      .eq("user_id", currentUser.id)
      .maybeSingle();

    if (sellerError) {
      showMessage(sellerError.message, true);
      return;
    }

    if (seller) {
      currentSeller = seller;
      await showSellerDashboard(seller);
      return;
    }

    showBuyerScreen();
  }

  // AUTH STATE LISTENER

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      recoveryMode = true;
      showPasswordRecovery();
      return;
    }

    if (recoveryMode) return;

    if (event === "SIGNED_OUT") {
      currentUser = null;
      currentProfile = null;
      currentSeller = null;
      showAuthScreen();
      return;
    }

    if (
      event === "SIGNED_IN" ||
      event === "INITIAL_SESSION" ||
      event === "USER_UPDATED"
    ) {
      setTimeout(() => {
        if (!recoveryMode) loadDashboard();
      }, 0);
    }
  });

  // START APPLICATION

  async function startGlobalMarket() {
    await loadPublicProducts();

    if (recoveryMode) {
      showPasswordRecovery();
    } else {
      await loadDashboard();
    }
  }

  startGlobalMarket();

})();
