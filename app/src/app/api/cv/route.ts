import { withUser } from "@/lib/accounts";
import { parseCv } from "@/lib/ai";
import { updateDB } from "@/lib/db";

export const maxDuration = 60;

export const POST = withUser(async (req: Request) => {
  let text = "";
  let pdfBase64: string | undefined;
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("multipart/form-data")) {
    const form = await req.formData();
    const file = form.get("file");
    text = String(form.get("text") ?? "");
    if (file && typeof file !== "string") {
      const buf = Buffer.from(await file.arrayBuffer());
      if (file.type === "application/pdf") pdfBase64 = buf.toString("base64");
      else text = `${text}\n${buf.toString("utf8")}`;
    }
  } else {
    text = String((await req.json()).text ?? "");
  }
  if (!text.trim() && !pdfBase64) return Response.json({ error: "Add a CV first." }, { status: 400 });
  try {
    const cv = await parseCv({ text, pdfBase64 });
    const profile = updateDB((db) => {
      db.profile.cv = cv;
      if (!db.profile.name && cv.name) db.profile.name = cv.name;
      db.profile.level = cv.level;
      return db.profile;
    });
    return Response.json({ cv, profile });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "We couldn't read that CV. You can paste the text instead." }, { status: 500 });
  }
});
