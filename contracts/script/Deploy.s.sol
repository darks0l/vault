// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script} from "forge-std/Script.sol";
import {SubmissionRegistry} from "../SubmissionRegistry.sol";

/// @notice Deploy SubmissionRegistry to Base Sepolia
/// @dev Run: forge script script/Deploy.s.sol --rpc-url base_sepolia --broadcast
contract Deploy is Script {
    function run() external {
        uint256 deployer = vm.envUint("PRIVATE_KEY");
        vm.startBroadcast(deployer);

        SubmissionRegistry registry = new SubmissionRegistry();
        console2.log("SubmissionRegistry deployed to:", address(registry));

        vm.stopBroadcast();
    }
}
