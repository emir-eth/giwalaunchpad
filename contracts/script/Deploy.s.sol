// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {GiwaLaunchpadEngagement} from "../src/GiwaLaunchpadEngagement.sol";

contract DeployGiwaLaunchpadEngagement is Script {
    function run() external {
        uint256 fee = vm.envOr("GIWA_LAUNCHPAD_FEE_WEI", uint256(0.0001 ether));
        vm.startBroadcast();
        GiwaLaunchpadEngagement engagement = new GiwaLaunchpadEngagement(fee);
        vm.stopBroadcast();
        console2.log("GiwaLaunchpadEngagement", address(engagement));
        console2.log("fee wei", fee);
    }
}
