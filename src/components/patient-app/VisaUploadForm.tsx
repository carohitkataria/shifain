"use client";

/**
 * An upload on the visa page. The page reloads after each one, so whatever the
 * patient has typed in the details form beside it goes along and is kept.
 */
export function VisaUploadForm({ action, className, children }: { action: (formData: FormData) => Promise<void>; className?: string; children: React.ReactNode }) {
  return (
    <form
      className={className}
      action={(formData) => {
        const details = document.getElementById("visa-details");
        if (details instanceof HTMLFormElement) {
          for (const [name, value] of new FormData(details)) if (!formData.has(name)) formData.append(name, value);
        }
        return action(formData);
      }}
    >
      {children}
    </form>
  );
}
