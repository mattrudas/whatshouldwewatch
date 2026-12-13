// Public settings for the browser. The Supabase URL and anon key are meant to be public:
// row-level security in the database decides what each signed-in user can read and write.
// With them unset, the site keeps sign-in switched off.
export default function handler(req, res) {
  const url = process.env.SUPABASE_URL || '', key = process.env.SUPABASE_ANON_KEY || '';
  res.setHeader('Cache-Control', 'no-store'); // tiny, and must change the moment keys change in Vercel
  res.status(200).json(url && key ? { supabaseUrl: url, supabaseAnonKey: key } : {});
}
