import { useEffect, useState } from "react";
export function useObjectUrl(blob: Blob | null): string | undefined {
    const [entry, setEntry] = useState<{ blob: Blob; url: string }>();
    useEffect(() => {
        // A rapid page or track switch can supersede the blob before the next paint.
        let url: string | undefined;
        const frame = requestAnimationFrame(() => {
            if (!blob) return setEntry(undefined);
            url = URL.createObjectURL(blob);
            setEntry({ blob, url });
        });
        return () => {
            cancelAnimationFrame(frame);
            if (url) URL.revokeObjectURL(url);
        };
    }, [blob]);
    return entry?.blob === blob ? entry.url : undefined;
}
