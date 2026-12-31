import { createClient } from "@/lib/supabase/client";

/**
 * ย่อขนาดรูปภาพฝั่งเบราว์เซอร์ให้ไม่เกิน 640px เพื่อประหยัดพื้นที่ Storage และโหลดเร็วบนมือถือ
 */
async function compressImageToBlob(file: File, maxSize = 640): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("ไม่สามารถอ่านไฟล์รูปภาพได้"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("ไฟล์นี้ไม่ใช่รูปภาพที่รองรับ"));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width >= height) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("ไม่สามารถประมวลผลรูปภาพได้"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error("บีบอัดรูปภาพไม่สำเร็จ"));
              return;
            }
            resolve(blob);
          },
          "image/jpeg",
          0.78
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadPartImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("กรุณาเลือกไฟล์รูปภาพ (JPG, PNG, WebP)");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("ขนาดไฟล์รูปภาพต้องไม่เกิน 10 MB");
  }

  const blob = await compressImageToBlob(file);
  const supabase = createClient();
  const randBytes = new Uint8Array(6);
  crypto.getRandomValues(randBytes);
  const randHex = Array.from(randBytes, (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
  const filePath = `parts/${Date.now()}-${randHex}.jpg`;

  const { error: uploadError } = await supabase.storage
    .from("part-images")
    .upload(filePath, blob, {
      contentType: "image/jpeg",
      upsert: true,
    });

  if (uploadError) {
    throw new Error(`อัปโหลดรูปภาพไม่สำเร็จ: ${uploadError.message}`);
  }

  const { data } = supabase.storage.from("part-images").getPublicUrl(filePath);
  return data.publicUrl;
}
