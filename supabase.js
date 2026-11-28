
// GLOBAL MARKET - Supabase Connection

const SUPABASE_URL = 'https://elyfvumqlzpnlqqbapbx.supabase.co';

const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_S9aO-XkkN_5y2oF0RmiDsA_bhG4rW_g';

const { createClient } = window.supabase;

window.supabaseClient = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

console.log('GLOBAL MARKET: Supabase connected successfully');
