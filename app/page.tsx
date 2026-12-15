import { CHECKED_ON, documents, NEXT_CHECK_ON } from "@/lib/sources";
import { Chat } from "./chat";

export default function Home() {
  return (
    <Chat
      checkedOn={CHECKED_ON}
      nextCheckOn={NEXT_CHECK_ON}
      sources={documents.map(
        (doc) => `${doc.title} (${doc.date} ${doc.dateLabel}, ${doc.kind})`,
      )}
    />
  );
}
