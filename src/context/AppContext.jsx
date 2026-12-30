import {createContext, useEffect, useState} from "react";
import {getUserDetails, getUserRbac} from "../services/auth/userDetails";

export const AppContext = createContext();

const initialUserData = null;

export const AppContextProvider =({children}) => {

    const [userData, setUserData] = useState(initialUserData);
    const [isLoading, setIsLoading] = useState(true);
    const [rbac, setRbac] = useState(null);


    
    useEffect(() => {
        const fetchUser = async () => {
            try{
                const [response, rbacResponse] = await Promise.all([
                    getUserDetails(),
                    getUserRbac(),
                ]);
                setUserData(response.data.userData);
                setRbac(rbacResponse.data);
            }catch(error){
                console.warn("User Not Authenticated");
                setUserData(initialUserData);
                setRbac(null);
            }finally{
                setIsLoading(false);
            }
        };
        fetchUser();
    }, []);


    const contextValue = {
        userData, setUserData, isLoading, rbac
    }

    return(
        <AppContext.Provider value={contextValue}>
            {children}
        </AppContext.Provider>
    )
}

