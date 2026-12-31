-- Nothing read this value until now, and the dashboard labelled it "Close
-- Confirmation". Whatever was typed there was not a request to close tickets,
-- which deletes their channels, so everyone starts with auto-close off.
UPDATE "TicketGuildSettings" SET "autoCloseHours" = 0 WHERE "autoCloseHours" <> 0;
