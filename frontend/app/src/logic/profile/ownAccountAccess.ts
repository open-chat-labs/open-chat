// What a user may do to their own account from their profile, in every tree. A suspension stops
// someone changing their profile. It doesn't stop them deleting the account, which is how they ask
// for their data to be erased, or linking another sign-in method or an email. The old UI's profile
// allowed both. A guest has no account.

export type OwnAccountAccess = {
    /** Change the username, display name, bio, photo and background. */
    editProfile: boolean;
    /** Link another sign-in method or an email, and delete the account. */
    manageAccount: boolean;
};

export function ownAccountAccess(anon: boolean, suspended: boolean): OwnAccountAccess {
    return {
        editProfile: !anon && !suspended,
        manageAccount: !anon,
    };
}
