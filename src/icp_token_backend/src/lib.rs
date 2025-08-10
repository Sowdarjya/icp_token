use candid::{CandidType, Deserialize, Principal};
use ic_cdk_macros::*;
use std::cell::RefCell;
use std::collections::{HashMap, HashSet};

thread_local! {
    // Token metadata
    static TOKEN_NAME: RefCell<String> = RefCell::new("EduCoin".to_string());
    static TOKEN_SYMBOL: RefCell<String> = RefCell::new("EDU".to_string());

    // Global token supply and balances
    static TOTAL_SUPPLY: RefCell<u128> = RefCell::new(0);
    static BALANCES: RefCell<HashMap<Principal, u128>> = RefCell::new(HashMap::new());

    // Creator principal
    static CREATOR: RefCell<Option<Principal>> = RefCell::new(None);

    // Track users who've already claimed airdrop
    static CLAIMED: RefCell<HashSet<Principal>> = RefCell::new(HashSet::new());
}

#[derive(CandidType, Deserialize)]
pub struct TransferResult {
    pub success: bool,
    pub message: String,
}

#[derive(CandidType, Deserialize)]
pub struct UserBalance {
    pub user: Principal,
    pub balance: u128,
}

impl TransferResult {
    fn ok(msg: &str) -> Self {
        Self { success: true, message: msg.to_string() }
    }
    fn err(msg: &str) -> Self {
        Self { success: false, message: msg.to_string() }
    }
}

#[init]
fn init() {
    let caller = ic_cdk::api::caller();
    CREATOR.with(|c| *c.borrow_mut() = Some(caller));
    let initial: u128 = 1_000_000;
    TOTAL_SUPPLY.with(|t| *t.borrow_mut() = initial);
    BALANCES.with(|b| { b.borrow_mut().insert(caller, initial); });
}

#[query]
fn name() -> String {
    TOKEN_NAME.with(|n| n.borrow().clone())
}

#[query]
fn symbol() -> String {
    TOKEN_SYMBOL.with(|s| s.borrow().clone())
}

#[query]
fn total_supply() -> u128 {
    TOTAL_SUPPLY.with(|t| *t.borrow())
}

#[query]
fn balance_of(p: Principal) -> u128 {
    BALANCES.with(|b| *b.borrow().get(&p).unwrap_or(&0))
}

#[query]
fn creator() -> Option<Principal> {
    CREATOR.with(|c| c.borrow().clone())
}

#[update]
fn transfer(to: Principal, amount: u128) -> TransferResult {
    let from = ic_cdk::api::caller();
    BALANCES.with(|b| {
        let mut map = b.borrow_mut();
        let from_bal = map.get(&from).copied().unwrap_or(0);
        if from_bal < amount {
            TransferResult::err("Not enough tokens")
        } else {
            map.insert(from, from_bal - amount);
            let to_bal = map.get(&to).copied().unwrap_or(0);
            map.insert(to, to_bal + amount);
            TransferResult::ok("Transfer successful")
        }
    })
}

#[update]
fn mint(to: Principal, amount: u128) -> TransferResult {
    let caller = ic_cdk::api::caller();
    let is_creator = CREATOR.with(|c| c.borrow().map_or(false, |p| p == caller));
    if !is_creator {
        return TransferResult::err("Only the creator can mint tokens");
    }

    TOTAL_SUPPLY.with(|t| *t.borrow_mut() += amount);
    BALANCES.with(|b| {
        let mut map = b.borrow_mut();
        let bal = map.get(&to).copied().unwrap_or(0);
        map.insert(to, bal + amount);
    });

    TransferResult::ok(&format!("Minted {} tokens to {}", amount, to))
}

#[update]
fn claim_airdrop(amount: u128) -> TransferResult {
    let caller = ic_cdk::api::caller();

    let already = CLAIMED.with(|c| c.borrow().contains(&caller));
    if already {
        return TransferResult::err("Airdrop already claimed");
    }

    CLAIMED.with(|c| { c.borrow_mut().insert(caller); });
    TOTAL_SUPPLY.with(|t| *t.borrow_mut() += amount);
    BALANCES.with(|b| {
        let mut map = b.borrow_mut();
        let bal = map.get(&caller).copied().unwrap_or(0);
        map.insert(caller, bal + amount);
    });

    TransferResult::ok(&format!("Airdropped {} tokens to you", amount))
}

#[query]
fn get_all_users() -> Vec<UserBalance> {
    BALANCES.with(|b| {
        b.borrow()
            .iter()
            .map(|(principal, balance)| UserBalance {
                user: *principal,
                balance: *balance,
            })
            .collect()
    })
}

#[query]
fn get_users_count() -> u32 {
    BALANCES.with(|b| b.borrow().len() as u32)
}

// Export Candid interface
candid::export_service!();
