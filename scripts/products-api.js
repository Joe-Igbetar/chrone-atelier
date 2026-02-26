import { supabase } from "./supabaseClient.js";

export async function fetchActiveProducts() {
  const { data, error } = await supabase
    .from("products")
    .select(`
      id,
      name,
      brand,
      price_ngn,
      description,
      stock,
      created_at,
      product_images (
        image_url,
        is_primary,
        sort_order
      )
    `)
    .eq("is_active", true)
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data || []).map(p => {
    const sortedImages = (p.product_images || [])
      .sort((a, b) =>
        (b.is_primary === true) - (a.is_primary === true) ||
        (a.sort_order ?? 0) - (b.sort_order ?? 0)
      );

    return {
      ...p,
      product_images: sortedImages
    };
  });
}