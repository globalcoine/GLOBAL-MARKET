
// GLOBAL MARKET - Supabase Connection

(() => {
  "use strict";

  const SUPABASE_URL =
    "https://elyfvumqlzpnlqqbapbx.supabase.co";

  const SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable_S9aO-XkkN_5y2oF0RmiDsA_bhG4rW_g";

  if (!window.supabase || !window.supabase.createClient) {
    console.error(
      "GLOBAL MARKET: Supabase library not found."
    );
    return;
  }

  try {
    window.supabaseClient = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      }
    );

    console.log(
      "GLOBAL MARKET: Supabase connected successfully."
    );

  } catch (error) {
    console.error(
      "GLOBAL MARKET: Supabase connection failed.",
      error
    );
  }
})();
