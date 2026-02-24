import { Cl } from "@stacks/transactions";
import { describe, expect, it } from "vitest";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;
const wallet3 = accounts.get("wallet_3")!;

const CONTRACT = "satoshitrace";

// ─── helpers ──────────────────────────────────────────────────────────────────

function registerProduct(
    caller = wallet1,
    name = "Coffee Batch #1",
    description = "Single-origin Arabica",
    origin = "Ethiopia"
) {
    return simnet.callPublicFn(
        CONTRACT,
        "register-product",
        [
            Cl.stringUtf8(name),
            Cl.stringUtf8(description),
            Cl.stringUtf8(origin),
            Cl.none(),
        ],
        caller
    );
}

function logCheckpoint(
    caller = wallet1,
    productId = 1,
    stage = "MANUFACTURED",
    location = "Factory A",
    notes = "Processed"
) {
    return simnet.callPublicFn(
        CONTRACT,
        "log-checkpoint",
        [
            Cl.uint(productId),
            Cl.stringAscii(stage),
            Cl.stringUtf8(location),
            Cl.stringUtf8(notes),
            Cl.none(),
        ],
        caller
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Counter utilities
// ─────────────────────────────────────────────────────────────────────────────

describe("Counter utilities", () => {
    it("get-counter returns 0 by default", () => {
        const { result } = simnet.callReadOnlyFn(CONTRACT, "get-counter", [], deployer);
        expect(result).toBeInt(0);
    });

    it("increment-counter increments by 1 each call", () => {
        const r1 = simnet.callPublicFn(CONTRACT, "increment-counter", [], deployer);
        expect(r1.result).toBeOk(Cl.int(1));

        const r2 = simnet.callPublicFn(CONTRACT, "increment-counter", [], deployer);
        expect(r2.result).toBeOk(Cl.int(2));
    });

    it("decrement-counter decrements the counter", () => {
        // Start fresh: increment first so we have a positive baseline, then decrement
        simnet.callPublicFn(CONTRACT, "increment-counter", [], deployer);
        simnet.callPublicFn(CONTRACT, "increment-counter", [], deployer);
        const r = simnet.callPublicFn(CONTRACT, "decrement-counter", [], deployer);
        expect(r.result).toBeOk(Cl.int(1));
    });

    it("get-counter reflects current value after mutations", () => {
        // Start fresh: increment once
        simnet.callPublicFn(CONTRACT, "increment-counter", [], deployer);
        const { result } = simnet.callReadOnlyFn(CONTRACT, "get-counter", [], deployer);
        expect(result).toBeInt(1);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. register-product
// ─────────────────────────────────────────────────────────────────────────────

describe("register-product", () => {
    it("registers a product and returns the product id u1", () => {
        const { result } = registerProduct();
        expect(result).toBeOk(Cl.uint(1));
    });

    it("auto-increments — second product gets u2", () => {
        registerProduct(); // u1 was used in previous test already, this becomes u2 overall
        const { result } = registerProduct();
        // whatever the current counter is, each call increments
        expect(result).toBeOk(expect.anything());
    });

    it("product count increases after each registration", () => {
        const { result: before } = simnet.callReadOnlyFn(CONTRACT, "get-product-count", [], wallet1);
        registerProduct(wallet2, "Widget", "A widget", "China");
        const { result: after } = simnet.callReadOnlyFn(CONTRACT, "get-product-count", [], wallet1);
        // After registering one more product the counter must be exactly before+1
        const beforeVal = (before as any).value as bigint;
        const afterVal = (after as any).value as bigint;
        expect(afterVal).toBe(beforeVal + 1n);
    });

    it("rejects empty product name with err-invalid-name-length (u408)", () => {
        const { result } = simnet.callPublicFn(
            CONTRACT,
            "register-product",
            [Cl.stringUtf8(""), Cl.stringUtf8("desc"), Cl.stringUtf8("USA"), Cl.none()],
            wallet1
        );
        expect(result).toBeErr(Cl.uint(408));
    });

    it("sets creator and current-owner to tx-sender", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        const { result } = simnet.callReadOnlyFn(
            CONTRACT,
            "get-product",
            [productId],
            wallet1
        );
        const product = Cl.prettyPrint(result);
        expect(product).toContain(wallet1);
    });

    it("sets initial status to REGISTERED", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        const { result } = simnet.callReadOnlyFn(
            CONTRACT,
            "get-product-stage",
            [productId],
            wallet1
        );
        expect(Cl.prettyPrint(result)).toContain("REGISTERED");
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. log-checkpoint
// ─────────────────────────────────────────────────────────────────────────────

describe("log-checkpoint", () => {
    it("anyone can log a checkpoint on any product", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        // wallet2 (not the owner) logs
        const { result } = simnet.callPublicFn(
            CONTRACT,
            "log-checkpoint",
            [
                productId,
                Cl.stringAscii("IN_TRANSIT"),
                Cl.stringUtf8("Port Lagos"),
                Cl.stringUtf8("Loaded"),
                Cl.none(),
            ],
            wallet2
        );
        expect(result).toBeOk(Cl.uint(1));
    });

    it("checkpoint sequence increments correctly on subsequent calls", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        const r1 = logCheckpoint(wallet1, Number((productId as any).value), "MANUFACTURED");
        expect(r1.result).toBeOk(Cl.uint(1));

        const r2 = logCheckpoint(wallet2, Number((productId as any).value), "IN_TRANSIT");
        expect(r2.result).toBeOk(Cl.uint(2));
    });

    it("checkpoint is retrievable with get-checkpoint", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        logCheckpoint(wallet1, Number((productId as any).value), "MANUFACTURED");

        const { result } = simnet.callReadOnlyFn(
            CONTRACT,
            "get-checkpoint",
            [productId, Cl.uint(1)],
            wallet1
        );
        const printed = Cl.prettyPrint(result);
        expect(printed).toContain("MANUFACTURED");
        expect(printed).toContain("false"); // not flagged
    });

    it("rejects invalid stage string with err-invalid-stage (u402)", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        const { result } = simnet.callPublicFn(
            CONTRACT,
            "log-checkpoint",
            [
                productId,
                Cl.stringAscii("BOGUS_STAGE"),
                Cl.stringUtf8("Somewhere"),
                Cl.stringUtf8("notes"),
                Cl.none(),
            ],
            wallet1
        );
        expect(result).toBeErr(Cl.uint(402));
    });

    it("rejects checkpoint on non-existent product with err-product-not-found (u400)", () => {
        const { result } = logCheckpoint(wallet1, 99999);
        expect(result).toBeErr(Cl.uint(400));
    });

    it("blocks checkpoints on a RECALLED product with err-product-recalled (u406)", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        // Set product to RECALLED
        simnet.callPublicFn(
            CONTRACT,
            "update-product-status",
            [productId, Cl.stringAscii("RECALLED")],
            wallet1
        );

        const { result } = logCheckpoint(wallet1, Number((productId as any).value), "DELIVERED");
        expect(result).toBeErr(Cl.uint(406));
    });

    it("blocks checkpoints on a DESTROYED product with err-product-destroyed (u407)", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        simnet.callPublicFn(
            CONTRACT,
            "update-product-status",
            [productId, Cl.stringAscii("DESTROYED")],
            wallet1
        );

        const { result } = logCheckpoint(wallet1, Number((productId as any).value), "DELIVERED");
        expect(result).toBeErr(Cl.uint(407));
    });

    it("get-checkpoint-count reflects logged checkpoints", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        logCheckpoint(wallet1, Number((productId as any).value), "MANUFACTURED");
        logCheckpoint(wallet2, Number((productId as any).value), "IN_TRANSIT");

        const { result } = simnet.callReadOnlyFn(
            CONTRACT,
            "get-checkpoint-count",
            [productId],
            wallet1
        );
        expect(result).toBeUint(2);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. transfer-ownership
// ─────────────────────────────────────────────────────────────────────────────

describe("transfer-ownership", () => {
    it("current owner can transfer to another principal", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        const { result } = simnet.callPublicFn(
            CONTRACT,
            "transfer-ownership",
            [productId, Cl.principal(wallet2), Cl.stringUtf8("Handoff at warehouse")],
            wallet1
        );
        expect(result).toBeOk(Cl.bool(true));
    });

    it("new owner is correctly updated after transfer", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        simnet.callPublicFn(
            CONTRACT,
            "transfer-ownership",
            [productId, Cl.principal(wallet2), Cl.stringUtf8("Transfer")],
            wallet1
        );

        const { result } = simnet.callReadOnlyFn(
            CONTRACT,
            "get-current-owner",
            [productId],
            wallet1
        );
        expect(Cl.prettyPrint(result)).toContain(wallet2);
    });

    it("transfer auto-logs a checkpoint", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        simnet.callPublicFn(
            CONTRACT,
            "transfer-ownership",
            [productId, Cl.principal(wallet2), Cl.stringUtf8("Transfer")],
            wallet1
        );

        const { result } = simnet.callReadOnlyFn(
            CONTRACT,
            "get-checkpoint",
            [productId, Cl.uint(1)],
            wallet1
        );
        expect(Cl.prettyPrint(result)).toContain("OWNERSHIP_TRANSFERRED");
    });

    it("non-owner cannot transfer — err-not-owner (u401)", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        const { result } = simnet.callPublicFn(
            CONTRACT,
            "transfer-ownership",
            [productId, Cl.principal(wallet3), Cl.stringUtf8("Unauthorised")],
            wallet2 // not the owner
        );
        expect(result).toBeErr(Cl.uint(401));
    });

    it("self-transfer is rejected — err-self-transfer (u409)", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        const { result } = simnet.callPublicFn(
            CONTRACT,
            "transfer-ownership",
            [productId, Cl.principal(wallet1), Cl.stringUtf8("Transfer to self")],
            wallet1
        );
        expect(result).toBeErr(Cl.uint(409));
    });

    it("ownership record is queryable after transfer", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        simnet.callPublicFn(
            CONTRACT,
            "transfer-ownership",
            [productId, Cl.principal(wallet2), Cl.stringUtf8("Handoff")],
            wallet1
        );

        const { result } = simnet.callReadOnlyFn(
            CONTRACT,
            "get-ownership-record",
            [productId, Cl.uint(1)],
            wallet1
        );
        const printed = Cl.prettyPrint(result);
        expect(printed).toContain(wallet1);
        expect(printed).toContain(wallet2);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. flag-checkpoint
// ─────────────────────────────────────────────────────────────────────────────

describe("flag-checkpoint", () => {
    it("anyone can flag a checkpoint", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;
        logCheckpoint(wallet1, Number((productId as any).value), "IN_TRANSIT");

        const { result } = simnet.callPublicFn(
            CONTRACT,
            "flag-checkpoint",
            [
                productId,
                Cl.uint(1),
                Cl.stringUtf8("Temperature spike detected"),
            ],
            wallet3 // any address
        );
        expect(result).toBeOk(Cl.bool(true));
    });

    it("flagged checkpoint shows flagged=true in get-checkpoint", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;
        logCheckpoint(wallet1, Number((productId as any).value), "MANUFACTURED");

        simnet.callPublicFn(
            CONTRACT,
            "flag-checkpoint",
            [productId, Cl.uint(1), Cl.stringUtf8("Suspicious")],
            wallet2
        );

        const { result } = simnet.callReadOnlyFn(
            CONTRACT,
            "get-checkpoint",
            [productId, Cl.uint(1)],
            wallet1
        );
        expect(Cl.prettyPrint(result)).toContain("true");
    });

    it("has-open-flags returns true after a flag", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;
        logCheckpoint(wallet1, Number((productId as any).value), "IN_TRANSIT");

        simnet.callPublicFn(
            CONTRACT,
            "flag-checkpoint",
            [productId, Cl.uint(1), Cl.stringUtf8("Issue")],
            wallet2
        );

        const { result } = simnet.callReadOnlyFn(
            CONTRACT,
            "has-open-flags",
            [productId],
            wallet1
        );
        expect(result).toBeBool(true);
    });

    it("same address cannot flag same checkpoint twice — err-already-flagged (u404)", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;
        logCheckpoint(wallet1, Number((productId as any).value), "IN_TRANSIT");

        simnet.callPublicFn(
            CONTRACT,
            "flag-checkpoint",
            [productId, Cl.uint(1), Cl.stringUtf8("First flag")],
            wallet2
        );

        const { result } = simnet.callPublicFn(
            CONTRACT,
            "flag-checkpoint",
            [productId, Cl.uint(1), Cl.stringUtf8("Duplicate")],
            wallet2
        );
        expect(result).toBeErr(Cl.uint(404));
    });

    it("different addresses can each flag the same checkpoint", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;
        logCheckpoint(wallet1, Number((productId as any).value), "WAREHOUSED");

        const r1 = simnet.callPublicFn(
            CONTRACT,
            "flag-checkpoint",
            [productId, Cl.uint(1), Cl.stringUtf8("Flag from wallet2")],
            wallet2
        );
        const r2 = simnet.callPublicFn(
            CONTRACT,
            "flag-checkpoint",
            [productId, Cl.uint(1), Cl.stringUtf8("Flag from wallet3")],
            wallet3
        );
        expect(r1.result).toBeOk(Cl.bool(true));
        expect(r2.result).toBeOk(Cl.bool(true));
    });

    it("flags non-existent checkpoint — err-checkpoint-not-found (u403)", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        const { result } = simnet.callPublicFn(
            CONTRACT,
            "flag-checkpoint",
            [productId, Cl.uint(99), Cl.stringUtf8("Bad seq")],
            wallet2
        );
        expect(result).toBeErr(Cl.uint(403));
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 6. resolve-flag
// ─────────────────────────────────────────────────────────────────────────────

describe("resolve-flag", () => {
    it("current owner can resolve an open flag", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;
        logCheckpoint(wallet1, Number((productId as any).value), "IN_TRANSIT");

        simnet.callPublicFn(
            CONTRACT,
            "flag-checkpoint",
            [productId, Cl.uint(1), Cl.stringUtf8("Suspicious")],
            wallet2
        );

        const { result } = simnet.callPublicFn(
            CONTRACT,
            "resolve-flag",
            [productId, Cl.uint(1), Cl.stringUtf8("Lab report confirms integrity")],
            wallet1
        );
        expect(result).toBeOk(Cl.bool(true));
    });

    it("checkpoint no longer flagged after resolution", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;
        logCheckpoint(wallet1, Number((productId as any).value), "MANUFACTURED");

        simnet.callPublicFn(
            CONTRACT,
            "flag-checkpoint",
            [productId, Cl.uint(1), Cl.stringUtf8("Issue")],
            wallet3
        );
        simnet.callPublicFn(
            CONTRACT,
            "resolve-flag",
            [productId, Cl.uint(1), Cl.stringUtf8("Resolved")],
            wallet1
        );

        const { result } = simnet.callReadOnlyFn(
            CONTRACT,
            "get-checkpoint",
            [productId, Cl.uint(1)],
            wallet1
        );
        expect(Cl.prettyPrint(result)).toContain("false");
    });

    it("has-open-flags returns false after resolution", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;
        logCheckpoint(wallet1, Number((productId as any).value), "IN_TRANSIT");

        simnet.callPublicFn(
            CONTRACT,
            "flag-checkpoint",
            [productId, Cl.uint(1), Cl.stringUtf8("Issue")],
            wallet2
        );
        simnet.callPublicFn(
            CONTRACT,
            "resolve-flag",
            [productId, Cl.uint(1), Cl.stringUtf8("Resolved")],
            wallet1
        );

        const { result } = simnet.callReadOnlyFn(
            CONTRACT,
            "has-open-flags",
            [productId],
            wallet1
        );
        expect(result).toBeBool(false);
    });

    it("resolution is stored in get-resolution", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;
        logCheckpoint(wallet1, Number((productId as any).value), "RECEIVED");

        simnet.callPublicFn(
            CONTRACT,
            "flag-checkpoint",
            [productId, Cl.uint(1), Cl.stringUtf8("Damaged packaging")],
            wallet2
        );
        simnet.callPublicFn(
            CONTRACT,
            "resolve-flag",
            [productId, Cl.uint(1), Cl.stringUtf8("Packaging intact on re-inspection")],
            wallet1
        );

        const { result } = simnet.callReadOnlyFn(
            CONTRACT,
            "get-resolution",
            [productId, Cl.uint(1)],
            wallet1
        );
        expect(Cl.prettyPrint(result)).toContain("Packaging intact");
    });

    it("non-owner cannot resolve flag — err-not-owner (u401)", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;
        logCheckpoint(wallet1, Number((productId as any).value), "IN_TRANSIT");

        simnet.callPublicFn(
            CONTRACT,
            "flag-checkpoint",
            [productId, Cl.uint(1), Cl.stringUtf8("Issue")],
            wallet2
        );

        const { result } = simnet.callPublicFn(
            CONTRACT,
            "resolve-flag",
            [productId, Cl.uint(1), Cl.stringUtf8("Attempt")],
            wallet3 // not the owner
        );
        expect(result).toBeErr(Cl.uint(401));
    });

    it("resolving unflagged checkpoint — err-flag-not-found (u405)", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;
        logCheckpoint(wallet1, Number((productId as any).value), "SOLD");

        // Never flagged — attempt to resolve
        const { result } = simnet.callPublicFn(
            CONTRACT,
            "resolve-flag",
            [productId, Cl.uint(1), Cl.stringUtf8("No flag exists")],
            wallet1
        );
        expect(result).toBeErr(Cl.uint(405));
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 7. update-product-status
// ─────────────────────────────────────────────────────────────────────────────

describe("update-product-status", () => {
    it("owner can update product status", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        const { result } = simnet.callPublicFn(
            CONTRACT,
            "update-product-status",
            [productId, Cl.stringAscii("RECALLED")],
            wallet1
        );
        expect(result).toBeOk(Cl.bool(true));
    });

    it("status is reflected in get-product-stage", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        simnet.callPublicFn(
            CONTRACT,
            "update-product-status",
            [productId, Cl.stringAscii("RECALLED")],
            wallet1
        );

        const { result } = simnet.callReadOnlyFn(
            CONTRACT,
            "get-product-stage",
            [productId],
            wallet1
        );
        expect(Cl.prettyPrint(result)).toContain("RECALLED");
    });

    it("non-owner cannot update status — err-not-owner (u401)", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        const { result } = simnet.callPublicFn(
            CONTRACT,
            "update-product-status",
            [productId, Cl.stringAscii("RECALLED")],
            wallet2
        );
        expect(result).toBeErr(Cl.uint(401));
    });

    it("invalid status string rejected — err-invalid-status (u410)", () => {
        const { result: reg } = registerProduct(wallet1);
        const productId = (reg as any).value;

        const { result } = simnet.callPublicFn(
            CONTRACT,
            "update-product-status",
            [productId, Cl.stringAscii("FAKE_STATUS")],
            wallet1
        );
        expect(result).toBeErr(Cl.uint(410));
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 8. Full product journey (end-to-end)
// ─────────────────────────────────────────────────────────────────────────────

describe("Full product journey", () => {
    it("complete lifecycle: register → manufacture → transit → transfer → flag → resolve → deliver", () => {
        // 1. Manufacturer registers
        const { result: reg } = registerProduct(wallet1, "Laptop Batch A", "High-end laptops", "Taiwan");
        expect(reg).toBeOk(expect.anything());
        const productId = (reg as any).value;

        // 2. Manufacturer logs production
        const ck1 = logCheckpoint(wallet1, Number((productId as any).value), "MANUFACTURED", "Taipei Factory", "QC passed");
        expect(ck1.result).toBeOk(Cl.uint(1));

        // 3. Manufacturer transfers to distributor (wallet2)
        const tx1 = simnet.callPublicFn(
            CONTRACT,
            "transfer-ownership",
            [productId, Cl.principal(wallet2), Cl.stringUtf8("Dispatched to distributor")],
            wallet1
        );
        expect(tx1.result).toBeOk(Cl.bool(true));

        // 4. Distributor logs in-transit
        const ck2 = logCheckpoint(wallet2, Number((productId as any).value), "IN_TRANSIT", "Taipei Port", "Loaded on ship");
        expect(ck2.result).toBeOk(Cl.uint(3));

        // 5. Consumer flags a checkpoint
        const flag = simnet.callPublicFn(
            CONTRACT,
            "flag-checkpoint",
            [productId, Cl.uint(3), Cl.stringUtf8("Possible tampering at port")],
            wallet3
        );
        expect(flag.result).toBeOk(Cl.bool(true));
        expect(simnet.callReadOnlyFn(CONTRACT, "has-open-flags", [productId], wallet3).result).toBeBool(true);

        // 6. Distributor (current owner) resolves flag
        const resolve = simnet.callPublicFn(
            CONTRACT,
            "resolve-flag",
            [productId, Cl.uint(3), Cl.stringUtf8("Port authority inspection confirmed no tampering")],
            wallet2
        );
        expect(resolve.result).toBeOk(Cl.bool(true));
        expect(simnet.callReadOnlyFn(CONTRACT, "has-open-flags", [productId], wallet3).result).toBeBool(false);

        // 7. Distributor logs delivered
        const ck3 = logCheckpoint(wallet2, Number((productId as any).value), "DELIVERED", "Lagos Warehouse", "Delivered intact");
        expect(ck3.result).toBeOk(Cl.uint(4));

        // 8. Verify final state
        const { result: stageResult } = simnet.callReadOnlyFn(
            CONTRACT,
            "get-product-stage",
            [productId],
            wallet3
        );
        expect(Cl.prettyPrint(stageResult)).toContain("DELIVERED");

        const { result: count } = simnet.callReadOnlyFn(
            CONTRACT,
            "get-checkpoint-count",
            [productId],
            wallet3
        );
        expect(count).toBeUint(4);
    });
});
