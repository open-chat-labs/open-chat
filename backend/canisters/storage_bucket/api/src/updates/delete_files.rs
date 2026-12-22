use candid::{CandidType, Principal};
use serde::{Deserialize, Serialize};
use ts_export::ts_export;
use types::FileId;

#[ts_export(storage_bucket, delete_files)]
#[derive(CandidType, Serialize, Deserialize, Debug)]
pub struct Args {
    pub file_ids: Vec<FileId>,
    // If set, only files with this owner are deleted. A canister shared by many users is an accessor
    // of all of their files, so names the user it is deleting the files for.
    #[ts(skip)]
    pub owner: Option<Principal>,
}

#[ts_export(storage_bucket, delete_files)]
#[derive(CandidType, Serialize, Deserialize, Debug)]
pub struct Response {
    pub success: Vec<FileId>,
    pub failures: Vec<DeleteFileFailure>,
}

#[ts_export(storage_bucket, delete_files)]
#[derive(CandidType, Serialize, Deserialize, Debug)]
pub struct DeleteFileFailure {
    pub file_id: FileId,
    pub reason: DeleteFileFailureReason,
}

#[ts_export(storage_bucket, delete_files)]
#[derive(CandidType, Serialize, Deserialize, Debug)]
pub enum DeleteFileFailureReason {
    NotFound,
    NotAuthorized,
}
