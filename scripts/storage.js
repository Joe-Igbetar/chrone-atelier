import { supabase } from "./supabaseClient.js";

export async function uploadProductImage(file, productId){
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const safeExt = ext.replace(/[^a-z0-9]/g, "") || "jpg";

  // Path: productId/timestamp-random.ext
  const path = `${productId}/${Date.now()}-${crypto.randomUUID()}.${safeExt}`;

  const { error: uploadError } = await supabase
    .storage
    .from("product-images")
    .upload(path, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type
    });

  if (uploadError) throw uploadError;

  // Public URL (bucket must be public)
  const { data } = supabase
    .storage
    .from("product-images")
    .getPublicUrl(path);

  return data.publicUrl;
}