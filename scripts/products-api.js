import { supabase } from "./supabaseClient.js";

export async function fetchActiveProducts(){
  const { data, error } = await supabase
    .from("products")
    .select(`
      id, name, brand, price_ngn, description, stock, created_at,
      product_images ( url, sort_order )
    `)
    .eq("is_active", true)
    .order("created_at", { ascending: false });

  if (error) throw error;

  // sort nested images
  return (data || []).map(p => ({
    ...p,
    product_images: (p.product_images || []).sort((a,b) => (a.sort_order||0) - (b.sort_order||0))
  }));
}