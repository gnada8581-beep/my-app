import { CHECKED_ON, documents } from "@/lib/sources";
import { Chat } from "./chat";

export default function Home() {
  return (
    <Chat
      checkedOn={CHECKED_ON}
      sources={documents.map(
        (doc) => `${doc.title} (${doc.date} ${doc.dateLabel}, ${doc.kind})`,
      )}
    />
  );
}
