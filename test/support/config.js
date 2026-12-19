// Test-only config: the dev config with debug logging silenced. The instrument is the sackpipa's
// (see sackpipaConfig.js), because the player tests run against the sackpipa instrument.
import dev from "../../src/js/config/config.dev";
import sackpipaConfig from "./sackpipaConfig";

export default { ...dev, shouldDebug: false, instrument: sackpipaConfig };
