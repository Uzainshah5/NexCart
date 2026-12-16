-- Enforce strict, immutable Customer vs. Wholesaler account isolation at the database level.

CREATE OR REPLACE FUNCTION prevent_user_role_mutation()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW."role" IS DISTINCT FROM OLD."role" THEN
    RAISE EXCEPTION 'Account role is immutable and cannot be changed. Create a new account instead.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_user_role_mutation ON "User";
CREATE TRIGGER trg_prevent_user_role_mutation
BEFORE UPDATE ON "User"
FOR EACH ROW
EXECUTE FUNCTION prevent_user_role_mutation();

CREATE OR REPLACE FUNCTION enforce_wholesaler_user_role()
RETURNS TRIGGER AS $$
DECLARE
  owner_role "Role";
BEGIN
  SELECT "role" INTO owner_role FROM "User" WHERE "id" = NEW."userId";
  IF owner_role IS DISTINCT FROM 'WHOLESALER'::"Role" THEN
    RAISE EXCEPTION 'Only WHOLESALER accounts can own a Wholesaler profile.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_enforce_wholesaler_user_role ON "Wholesaler";
CREATE TRIGGER trg_enforce_wholesaler_user_role
BEFORE INSERT OR UPDATE ON "Wholesaler"
FOR EACH ROW
EXECUTE FUNCTION enforce_wholesaler_user_role();

CREATE OR REPLACE FUNCTION enforce_customer_user_role()
RETURNS TRIGGER AS $$
DECLARE
  owner_role "Role";
BEGIN
  SELECT "role" INTO owner_role FROM "User" WHERE "id" = NEW."userId";
  IF owner_role IS DISTINCT FROM 'CUSTOMER'::"Role" THEN
    RAISE EXCEPTION 'Only CUSTOMER accounts can own customer cart or B2B buyer profile records.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_enforce_cart_customer_role ON "Cart";
CREATE TRIGGER trg_enforce_cart_customer_role
BEFORE INSERT OR UPDATE ON "Cart"
FOR EACH ROW
EXECUTE FUNCTION enforce_customer_user_role();

DROP TRIGGER IF EXISTS trg_enforce_b2b_cart_customer_role ON "B2BCart";
CREATE TRIGGER trg_enforce_b2b_cart_customer_role
BEFORE INSERT OR UPDATE ON "B2BCart"
FOR EACH ROW
EXECUTE FUNCTION enforce_customer_user_role();

DROP TRIGGER IF EXISTS trg_enforce_business_profile_customer_role ON "BusinessProfile";
CREATE TRIGGER trg_enforce_business_profile_customer_role
BEFORE INSERT OR UPDATE ON "BusinessProfile"
FOR EACH ROW
EXECUTE FUNCTION enforce_customer_user_role();
