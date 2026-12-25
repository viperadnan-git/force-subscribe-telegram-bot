/** Something the person can act on, worded for them. */
export class Refusal extends Error {
    constructor(message, code = "REFUSED") {
        super(message);
        this.code = code;
    }
}

const text = (error) => error?.description ?? "";

/** How getChatMember says "not in that chat". */
export const isNotMember = (error) =>
    /user not found|member not found|PARTICIPANT_ID_INVALID|USER_NOT_PARTICIPANT/i.test(
        text(error),
    );

/** The bot lost the chat or a right in it. Anything unrecognised is taken as
 * passing: switching a working group off is the worse mistake. */
export const isLostAccess = (error) =>
    /chat not found|bot was kicked|bot is not a member|CHAT_ADMIN_REQUIRED|member list is inaccessible|need administrator rights|not enough rights|CHANNEL_PRIVATE|chat was (deactivated|deleted)|message can't be deleted/i.test(
        text(error),
    );

/** The person cannot be written to. */
export const isUnreachable = (error) =>
    error?.code === 403 || /chat not found|PEER_ID_INVALID/i.test(text(error));

export const describe = (error) => error?.description ?? error?.message;
