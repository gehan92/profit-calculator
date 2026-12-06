import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { checkLogoFile, LOGO_BUCKET, logoDataUrl, logoPathOf, type LogoCheck } from "./logo-file";

/** Thrown when Storage refuses or fails a logo request. */
export class LogoStorageError extends Error {
  constructor(action: string, cause: { message: string }) {
    super(`Could not ${action}: ${cause.message}`);
    this.name = "LogoStorageError";
  }
}

/**
 * The shop logo in the private bucket "logos" (migration 0016). Every call goes
 * through the person's own login: the Owner and the Viewer can read it, only the
 * Owner of a Pro shop can add or replace it, the Owner can always remove it.
 */
export class ReportLogoStore {
  constructor(private readonly db: SupabaseClient<Database>) {}

  /** The logo as a picture ready to draw, or `null` when there is none (or it cannot be read). */
  async dataUrl(logoPath: string | null): Promise<string | null> {
    if (!logoPath) return null;
    const { data, error } = await this.db.storage.from(LOGO_BUCKET).download(logoPath);
    if (error || !data) return null;
    const bytes = new Uint8Array(await data.arrayBuffer());
    // Whatever is in the bucket is shown only when it really is a PNG or a JPG.
    const checked = checkLogoFile(bytes);
    return checked.ok ? logoDataUrl(bytes, checked.type) : null;
  }

  /** Puts a new logo in place of the old one. Returns what was wrong with the file when it is refused. */
  async save(businessId: string, bytes: Uint8Array): Promise<LogoCheck> {
    const checked = checkLogoFile(bytes);
    if (!checked.ok) return checked;
    const { error } = await this.db.storage
      .from(LOGO_BUCKET)
      .upload(logoPathOf(businessId), bytes, { contentType: checked.type, upsert: true, cacheControl: "0" });
    if (error) throw new LogoStorageError("save the logo", error);
    return checked;
  }

  /** Removes the logo file. */
  async remove(businessId: string): Promise<void> {
    const { error } = await this.db.storage.from(LOGO_BUCKET).remove([logoPathOf(businessId)]);
    if (error) throw new LogoStorageError("remove the logo", error);
  }
}
